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

// Zoom and pan of the displayed photo: a scale and a translation of its slide's .zoomWrapper.
// Scale 1 is the photo fitting the screen. The translation is from the center of the screen;
// the photo cannot be moved past its edges.
class CZoomPan
{
    static get DURATION() { return 300; }

    constructor( p_viewport )
    {
        this.viewport = p_viewport;
        this.wrapper = null;
        this.maxScale = 4;
        this.scale = 1;
        this.x = 0;
        this.y = 0;
        this.gestureStart = null;
        this.settledEvent = new CEvent();   // A zoom ended: the scale
    }

    get zoomed()
    {
        return this.scale > 1.01;
    }

    // The photo to zoom. p_maxScale: the scale at which the photo is twice its largest file's size.
    attach( p_wrapper, p_maxScale )
    {
        if( p_wrapper !== this.wrapper ) {
            this.wrapper = p_wrapper;
            this.scale = 1;
            this.x = 0;
            this.y = 0;
        }
        this.maxScale = Math.max( 2, p_maxScale );
    }

    // Back to fitting the screen. Without animation, for the photos leaving the screen.
    reset( p_duration = 0 )
    {
        const wasZoomed = this.zoomed;
        this.scale = 1;
        this.x = 0;
        this.y = 0;
        this.apply( p_duration );
        if( wasZoomed ) {
            this.settledEvent.fire( 1 );
        }
    }

    apply( p_duration )
    {
        if( !this.wrapper ) {
            return;
        }
        this.wrapper.style.transition = p_duration > 0 ? "transform " + p_duration + "ms cubic-bezier(0.2, 0.7, 0.3, 1)" : "none";
        this.wrapper.style.transform = this.zoomed || this.x !== 0 || this.y !== 0
            ? "translate3d(" + this.x + "px," + this.y + "px,0) scale(" + this.scale + ")"
            : "";
        this.viewport.classList.toggle( "zoomed", this.zoomed );
    }

    // A point of the screen, relative to its center
    fromClient( p_x, p_y )
    {
        const rect = this.viewport.getBoundingClientRect();
        return { x: p_x - rect.left - rect.width / 2, y: p_y - rect.top - rect.height / 2 };
    }

    // The translations allowed at a scale, on each axis: until the photo's edges reach the screen's.
    // The photo may be off the center of the screen, beside the toolbar: the limits are not symmetrical then.
    bounds( p_scale )
    {
        const frame = this.wrapper.firstElementChild;
        const axis = ( p_start, p_size, p_screen ) => {
            const start = p_screen / 2 + ( p_start - p_screen / 2 ) * p_scale;     // Of the photo, not translated
            const end = start + p_size * p_scale;
            return { min: Math.min( 0, p_screen - end ), max: Math.max( 0, -start ) };
        };
        return {
            x: axis( frame.offsetLeft, frame.offsetWidth, this.viewport.clientWidth ),
            y: axis( frame.offsetTop, frame.offsetHeight, this.viewport.clientHeight )
        };
    }

    clampPosition()
    {
        const bounds = this.bounds( this.scale );
        this.x = Math.max( bounds.x.min, Math.min( bounds.x.max, this.x ) );
        this.y = Math.max( bounds.y.min, Math.min( bounds.y.max, this.y ) );
    }

    // Zooms to a scale, keeping the point under (p_clientX, p_clientY) where it is
    zoomTo( p_scale, p_clientX, p_clientY, p_duration )
    {
        if( !this.wrapper ) {
            return;
        }
        const scale = Math.max( 1, Math.min( this.maxScale, p_scale ) );
        const point = this.fromClient( p_clientX, p_clientY );
        this.x = point.x - ( point.x - this.x ) * scale / this.scale;
        this.y = point.y - ( point.y - this.y ) * scale / this.scale;
        this.scale = scale;
        this.clampPosition();
        this.apply( p_duration );
        this.settledEvent.fire( this.scale );
    }

    // Double tap: zooms in at the point, or back to fitting the screen
    toggle( p_clientX, p_clientY )
    {
        if( this.zoomed ) {
            this.reset( CZoomPan.DURATION );
        }
        else {
            this.zoomTo( Math.min( 2.5, this.maxScale ), p_clientX, p_clientY, CZoomPan.DURATION );
        }
    }

    // Keyboard: zooms around the center of the screen
    zoomBy( p_factor )
    {
        const rect = this.viewport.getBoundingClientRect();
        this.zoomTo( this.scale * p_factor, rect.left + rect.width / 2, rect.top + rect.height / 2, CZoomPan.DURATION / 2 );
    }


    //////// Pinch ////////

    pinchStart( p_cx, p_cy )
    {
        this.gestureStart = { scale: this.scale, x: this.x, y: this.y, center: this.fromClient( p_cx, p_cy ) };
    }

    // The point under the fingers' center at the start follows that center
    pinch( p_scale, p_cx, p_cy )
    {
        const start = this.gestureStart;
        if( !start || !this.wrapper ) {
            return;
        }
        // Beyond the limits, the photo resists
        let scale = start.scale * p_scale;
        if( scale < 1 ) {
            scale = 1 - ( 1 - scale ) * 0.4;
        }
        else if( scale > this.maxScale ) {
            scale = this.maxScale + ( scale - this.maxScale ) * 0.3;
        }
        const center = this.fromClient( p_cx, p_cy );
        this.x = center.x - ( start.center.x - start.x ) * scale / start.scale;
        this.y = center.y - ( start.center.y - start.y ) * scale / start.scale;
        this.scale = scale;
        this.apply( 0 );
    }

    pinchEnd()
    {
        this.gestureStart = null;
        if( !this.wrapper ) {
            return;
        }
        if( this.scale < 1.05 ) {
            this.scale = 1;
        }
        // Back within the limits, around the center of the screen
        if( this.scale > this.maxScale ) {
            this.x = this.x * this.maxScale / this.scale;
            this.y = this.y * this.maxScale / this.scale;
            this.scale = this.maxScale;
        }
        this.clampPosition();
        this.apply( CZoomPan.DURATION );
        this.settledEvent.fire( this.scale );
    }


    //////// Pan ////////

    panStart()
    {
        this.gestureStart = { x: this.x, y: this.y };
    }

    // Returns how far the finger went past the photo's left or right edge: the carousel takes it over
    pan( p_dx, p_dy )
    {
        const start = this.gestureStart;
        if( !start || !this.wrapper ) {
            return 0;
        }
        const bounds = this.bounds( this.scale );
        const x = start.x + p_dx;
        const y = start.y + p_dy;
        this.x = Math.max( bounds.x.min, Math.min( bounds.x.max, x ) );
        const overflowY = y - Math.max( bounds.y.min, Math.min( bounds.y.max, y ) );
        this.y = y - overflowY + overflowY * 0.3;    // Resists vertically
        this.apply( 0 );
        return x - this.x;
    }

    // The photo goes on with the finger's velocity, then stops
    panEnd( p_vx, p_vy )
    {
        this.gestureStart = null;
        if( !this.wrapper ) {
            return;
        }
        this.x += p_vx * 250;
        this.y += p_vy * 250;
        this.clampPosition();
        this.apply( Math.abs( p_vx ) + Math.abs( p_vy ) > 0.1 ? 500 : CZoomPan.DURATION / 2 );
    }

    // Moves the photo by a distance: the wheel or the trackpad
    panBy( p_dx, p_dy )
    {
        this.x -= p_dx;
        this.y -= p_dy;
        this.clampPosition();
        this.apply( 0 );
    }
}
