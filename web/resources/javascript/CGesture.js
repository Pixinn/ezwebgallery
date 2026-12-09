/*
 *  EZWebGallery:
 *  Copyright (C) 2026 Christophe Meneboeuf <christophe@xtof.info>
 *
 *  This program is free software: you can redistribute it and/or modify
 *  it under the terms of the GNU General Public License as published by
 *  the Free Software Foundation, either version 3 of the License, or
 *  (at your option) any later version.
 *
 *  This program is distributed in the hope that it will be useful,
 *  but WITHOUT ANY WARRANTY; without even the implied warranty of
 *  MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 *  GNU General Public License for more details.
 *
 *  You should have received a copy of the GNU General Public License
 *  along with this program.  If not, see <http://www.gnu.org/licenses/>.
*/

// Recognizes the gestures made on an element with a finger, a mouse or a pen (Pointer Events):
// drag (with its release velocity), pinch, tap and double tap.
// The handler is an object; it implements the methods it needs, all optional:
//   tap( x, y, pointerType )           double tap is not possible anymore
//   doubleTap( x, y, pointerType )
//   dragStart( x, y, pointerType )     returns false to ignore the drag
//   drag( dx, dy, x, y )               dx, dy: from the start of the drag
//   dragEnd( dx, dy, vx, vy )          vx, vy: release velocity, in pixels per millisecond
//   pinchStart( cx, cy )
//   pinch( scale, cx, cy )             scale: from the start of the pinch; cx, cy: current center
//   pinchEnd()
// Coordinates are the client's (viewport's).
class CGesture
{
    static get SLOP()             { return 8; }    // Pixels moved before a press becomes a drag
    static get TAP_DURATION()     { return 500; }  // Longer is not a tap
    static get DOUBLE_TAP_DELAY() { return 280; }
    static get DOUBLE_TAP_SLOP()  { return 30; }

    constructor( p_element, p_handler )
    {
        this.element = p_element;
        this.handler = p_handler;
        this.pointers = new Map();      // pointerId -> { x, y }
        this.state = "idle";            // idle | pending | drag | pinch | done
        this.start = null;              // { x, y, time, pointerType } of the press or of the drag
        this.samples = [];              // Recent positions, for the velocity
        this.pinchStart = null;         // { distance }
        this.lastTap = null;            // { x, y, time }
        this.tapTimer = null;

        p_element.addEventListener( "pointerdown", ( e ) => this.onDown( e ) );
        p_element.addEventListener( "pointermove", ( e ) => this.onMove( e ) );
        p_element.addEventListener( "pointerup", ( e ) => this.onUp( e, false ) );
        p_element.addEventListener( "pointercancel", ( e ) => this.onUp( e, true ) );
        // No native image drag or selection
        p_element.addEventListener( "dragstart", ( e ) => e.preventDefault() );
    }

    call( p_method, ...p_args )
    {
        return ( typeof this.handler[ p_method ] === "function" ) ? this.handler[ p_method ]( ...p_args ) : undefined;
    }

    onDown( p_event )
    {
        if( p_event.pointerType === "mouse" && p_event.button !== 0 ) {
            return;
        }
        // Not on the buttons over the photo
        if( p_event.target.closest( "button, a, .toolbar" ) ) {
            return;
        }
        try { this.element.setPointerCapture( p_event.pointerId ); } catch( e ) { /* Already released */ }
        this.pointers.set( p_event.pointerId, { x: p_event.clientX, y: p_event.clientY } );

        if( this.pointers.size === 1 ) {
            this.state = "pending";
            this.start = { x: p_event.clientX, y: p_event.clientY, time: p_event.timeStamp, pointerType: p_event.pointerType };
            this.samples = [ { x: p_event.clientX, y: p_event.clientY, time: p_event.timeStamp } ];
        }
        else if( this.pointers.size === 2 ) {
            // A second finger: the drag, if any, becomes a pinch
            if( this.state === "drag" ) {
                this.call( "dragEnd", 0, 0, 0, 0 );
            }
            this.beginPinch();
        }
        // A third finger is ignored
    }

    onMove( p_event )
    {
        const pointer = this.pointers.get( p_event.pointerId );
        if( !pointer ) {
            return;
        }
        pointer.x = p_event.clientX;
        pointer.y = p_event.clientY;

        if( this.state === "pinch" ) {
            const [ a, b ] = [ ...this.pointers.values() ];
            const distance = Math.hypot( a.x - b.x, a.y - b.y );
            this.call( "pinch", distance / this.pinchStart.distance, ( a.x + b.x ) / 2, ( a.y + b.y ) / 2 );
            return;
        }

        this.samples.push( { x: pointer.x, y: pointer.y, time: p_event.timeStamp } );
        while( this.samples.length > 2 && p_event.timeStamp - this.samples[ 0 ].time > 100 ) {
            this.samples.shift();
        }

        const dx = pointer.x - this.start.x;
        const dy = pointer.y - this.start.y;
        if( this.state === "pending" && Math.hypot( dx, dy ) > CGesture.SLOP ) {
            this.cancelTap();
            this.state = ( this.call( "dragStart", this.start.x, this.start.y, this.start.pointerType ) === false ) ? "done" : "drag";
        }
        if( this.state === "drag" ) {
            this.call( "drag", dx, dy, pointer.x, pointer.y );
        }
    }

    onUp( p_event, p_cancelled )
    {
        const pointer = this.pointers.get( p_event.pointerId );
        if( !pointer ) {
            return;
        }
        this.pointers.delete( p_event.pointerId );

        if( this.state === "pinch" ) {
            this.call( "pinchEnd" );
            if( this.pointers.size === 1 ) {
                // The remaining finger drags from where it is
                const [ remaining ] = [ ...this.pointers.values() ];
                this.start = { x: remaining.x, y: remaining.y, time: p_event.timeStamp, pointerType: p_event.pointerType };
                this.samples = [ { x: remaining.x, y: remaining.y, time: p_event.timeStamp } ];
                this.state = ( this.call( "dragStart", remaining.x, remaining.y, p_event.pointerType ) === false ) ? "done" : "drag";
            }
            else {
                this.state = "idle";
            }
            return;
        }
        if( this.pointers.size > 0 ) {
            return;
        }

        if( this.state === "drag" ) {
            const velocity = this.velocity( p_event.timeStamp );
            this.call( "dragEnd", pointer.x - this.start.x, pointer.y - this.start.y, velocity.x, velocity.y );
        }
        else if( this.state === "pending" && !p_cancelled && p_event.timeStamp - this.start.time < CGesture.TAP_DURATION ) {
            this.onTap( pointer.x, pointer.y, this.start.pointerType, p_event.timeStamp );
        }
        this.state = "idle";
    }

    beginPinch()
    {
        const [ a, b ] = [ ...this.pointers.values() ];
        this.cancelTap();
        this.lastTap = null;
        this.state = "pinch";
        this.pinchStart = { distance: Math.max( 1, Math.hypot( a.x - b.x, a.y - b.y ) ) };
        this.call( "pinchStart", ( a.x + b.x ) / 2, ( a.y + b.y ) / 2 );
    }

    // A tap is reported once it cannot be the first one of a double tap anymore
    onTap( p_x, p_y, p_pointerType, p_time )
    {
        const last = this.lastTap;
        if( last && p_time - last.time < CGesture.DOUBLE_TAP_DELAY &&
            Math.hypot( p_x - last.x, p_y - last.y ) < CGesture.DOUBLE_TAP_SLOP ) {
            this.cancelTap();
            this.lastTap = null;
            this.call( "doubleTap", p_x, p_y, p_pointerType );
            return;
        }
        this.lastTap = { x: p_x, y: p_y, time: p_time };
        this.cancelTap();
        this.tapTimer = setTimeout( () => {
            this.tapTimer = null;
            this.call( "tap", p_x, p_y, p_pointerType );
        }, CGesture.DOUBLE_TAP_DELAY );
    }

    cancelTap()
    {
        if( this.tapTimer !== null ) {
            clearTimeout( this.tapTimer );
            this.tapTimer = null;
        }
    }

    // Over the last 100ms
    velocity( p_now )
    {
        const first = this.samples[ 0 ];
        const last = this.samples[ this.samples.length - 1 ];
        const duration = last.time - first.time;
        // Holding still before releasing: no velocity
        if( duration <= 0 || p_now - last.time > 80 ) {
            return { x: 0, y: 0 };
        }
        return { x: ( last.x - first.x ) / duration, y: ( last.y - first.y ) / duration };
    }
}
