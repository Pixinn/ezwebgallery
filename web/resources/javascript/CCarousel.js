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

// Three slides side by side: the previous photo, the current one and the next one.
// The track holding them follows the finger, then slides to the next or previous photo, or springs back.
// The photos away from the middle of the screen are smaller: they grow when entering it.
// After a change, the slides rotate: only the one entering at the edge gets new content.
//
// p_renderer.fill( slide, id ) puts a photo in a slide; id is null for an empty slide (before the first photo...)
class CCarousel
{
    static get GAP()      { return 32; }   // Pixels between two slides
    static get DURATION() { return 420; }  // Of a full slide, in ms
    static get EASING()   { return "cubic-bezier(0.2, 0.7, 0.3, 1)"; }
    static get SIDE_SCALE() { return 0.8; } // Of a slide one screen away from the middle

    constructor( p_viewport, p_nbPhotos, p_renderer )
    {
        this.viewport = p_viewport;
        this.nbPhotos = p_nbPhotos;
        this.renderer = p_renderer;
        this.track = document.createElement( "div" );
        this.track.className = "track";
        this.slides = [];
        for( let i = 0; i < 3; i++ ) {
            const slide = document.createElement( "div" );
            slide.className = "slide";
            this.track.appendChild( slide );
            this.slides.push( slide );
        }
        p_viewport.appendChild( this.track );

        this.ids = [ null, null, null ];   // Of the previous, current and next slides
        this.offset = 0;
        this.animation = null;              // { direction, timer, onEnd }
        this.changedEvent = new CEvent();   // The current photo changed: its id
        this.settledEvent = new CEvent();   // The track is at rest
    }

    get current()      { return this.ids[ 1 ]; }
    get currentSlide() { return this.slides[ 1 ]; }
    hasPrevious()      { return this.ids[ 0 ] !== null; }
    hasNext()          { return this.ids[ 2 ] !== null; }

    validId( p_id )
    {
        return ( p_id >= 1 && p_id <= this.nbPhotos ) ? p_id : null;
    }

    // Displays a photo, without any animation
    show( p_id )
    {
        this.finishAnimation();
        this.ids = [ this.validId( p_id - 1 ), p_id, this.validId( p_id + 1 ) ];
        // The current photo first: it is requested first
        this.renderer.fill( this.slides[ 1 ], this.ids[ 1 ] );
        this.renderer.fill( this.slides[ 2 ], this.ids[ 2 ] );
        this.renderer.fill( this.slides[ 0 ], this.ids[ 0 ] );
        this.layout();
        this.setOffset( 0, 0 );
        this.changedEvent.fire( p_id );
        this.settledEvent.fire( p_id );
    }

    step()
    {
        return this.viewport.clientWidth + CCarousel.GAP;
    }

    // Places the slides, after a resize for instance
    layout()
    {
        this.placeSlides( 0 );
    }

    setOffset( p_x, p_duration )
    {
        this.offset = p_x;
        this.track.style.transition = CCarousel.transition( p_duration );
        this.track.style.transform = "translate3d(" + p_x + "px,0,0)";
        this.placeSlides( p_duration );
    }

    static transition( p_duration )
    {
        return p_duration > 0 ? "transform " + p_duration + "ms " + CCarousel.EASING : "none";
    }

    // Side by side on the track. A slide is smaller the farther it is from the middle of the screen: the photo
    // grows when entering the screen and shrinks when leaving it. Animated as the track: the size follows the move.
    placeSlides( p_duration )
    {
        const step = this.step();
        const transition = CCarousel.transition( p_duration );
        this.slides.forEach( ( slide, k ) => {
            const x = ( k - 1 ) * step;
            const distance = Math.min( 1, Math.abs( x + this.offset ) / step );
            const scale = 1 - ( 1 - CCarousel.SIDE_SCALE ) * distance;
            slide.style.transition = transition;
            slide.style.transform = "translate3d(" + x + "px,0,0) scale(" + scale.toFixed( 4 ) + ")";
        } );
    }

    // The track follows the finger. There is resistance where there is no photo.
    drag( p_dx )
    {
        this.finishAnimation();
        let x = p_dx;
        if( ( x > 0 && !this.hasPrevious() ) || ( x < 0 && !this.hasNext() ) ) {
            x = x * 0.3;
        }
        this.setOffset( x, 0 );
    }

    // The finger is released: changes the photo if the drag was long or fast enough
    release( p_vx )
    {
        const threshold = this.viewport.clientWidth * 0.2;
        let direction = 0;
        if( ( this.offset < -threshold || p_vx < -0.3 ) && p_vx <= 0.3 && this.hasNext() ) {
            direction = 1;
        }
        else if( ( this.offset > threshold || p_vx > 0.3 ) && p_vx >= -0.3 && this.hasPrevious() ) {
            direction = -1;
        }
        this.slideTo( direction, p_vx );
    }

    next()
    {
        this.finishAnimation();
        if( this.hasNext() ) {
            this.slideTo( 1, 0 );
        }
    }

    previous()
    {
        this.finishAnimation();
        if( this.hasPrevious() ) {
            this.slideTo( -1, 0 );
        }
    }

    // Animates the track to the next (1) or previous (-1) photo, or back (0)
    slideTo( p_direction, p_velocity )
    {
        const target = -p_direction * this.step();
        const distance = Math.abs( target - this.offset );
        // Faster when the finger was fast, slower for a short distance
        let duration = CCarousel.DURATION * Math.min( 1, distance / this.step() + 0.3 );
        if( Math.abs( p_velocity ) > 0.1 ) {
            duration = Math.min( duration, Math.max( 168, distance / Math.abs( p_velocity ) ) );
        }
        if( window.matchMedia( "(prefers-reduced-motion: reduce)" ).matches ) {
            duration = 0;
        }

        this.setOffset( target, duration );
        const onEnd = () => {
            this.animation = null;
            if( p_direction !== 0 ) {
                this.rotate( p_direction );
            }
            this.settledEvent.fire( this.current );
        };
        if( duration === 0 ) {
            onEnd();
        }
        else {
            this.animation = { onEnd: onEnd, timer: setTimeout( onEnd, duration + 20 ) };
        }
        // The new photo is known now, before the end of the animation
        if( p_direction !== 0 ) {
            this.changedEvent.fire( this.ids[ 1 + p_direction ] );
        }
    }

    // A new request during an animation: the animation ends at once
    finishAnimation()
    {
        if( this.animation ) {
            clearTimeout( this.animation.timer );
            this.animation.onEnd();
        }
    }

    rotate( p_direction )
    {
        if( p_direction > 0 ) {
            this.slides.push( this.slides.shift() );
            const current = this.ids[ 2 ];
            this.ids = [ this.ids[ 1 ], current, this.validId( current + 1 ) ];
            this.renderer.fill( this.slides[ 2 ], this.ids[ 2 ] );
        }
        else {
            this.slides.unshift( this.slides.pop() );
            const current = this.ids[ 0 ];
            this.ids = [ this.validId( current - 1 ), current, this.ids[ 1 ] ];
            this.renderer.fill( this.slides[ 0 ], this.ids[ 0 ] );
        }
        this.layout();
        this.setOffset( 0, 0 );
    }
}
