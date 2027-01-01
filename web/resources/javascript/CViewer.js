/*
 *  EZWebGallery:
 *  Copyright (C) 2027 Christophe Meneboeuf <christophe@xtof.info>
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

// The photo viewer: a carousel driven by the fingers, the mouse and the keyboard.
// Photo ids are 1-based.
class CViewer
{
    static get BOUNCE_DELAY() { return 70; }   // ms: a key pressed again sooner after its release is bouncing

    constructor( p_properties, p_$screen, p_url )
    {
        this.properties = p_properties;
        this.photos = p_properties.photos.list;
        this.url = p_url;
        this.screen = p_$screen[ 0 ];
        this.viewport = p_$screen.find( "#photoViewport" )[ 0 ];
        this.caption = p_$screen.find( "#photoCaption" )[ 0 ];
        this.$previous = p_$screen.find( ".navPrevious" );
        this.$next = p_$screen.find( ".navNext" );

        this.strategy = new CPhotoStrategy( p_properties );
        const technical = p_properties.photos.technical;
        this.cache = new CImageCache( technical.cacheSize );
        this.loader = new CPrefetcher( this.cache, this.photos.length, technical.prefetchSize, ( id ) => this.fileFor( id ) );
        this.placeholderSet = CViewer.placeholderSet( p_properties.index.thumbnails.sets );
        this.thumbnailSource = null;    // id -> url of the thumbnail displayed by the index, or null
        this.carousel = new CCarousel( this.viewport, this.photos.length, this );
        this.gesture = new CGesture( this.viewport, this );
        this.zoom = new CZoomPan( this.viewport );
        this.zoom.settledEvent.subscribe( ( scale ) => this.onZoomed( scale ) );
        this.chrome = new CChrome( p_$screen, this.photos.some( ( photo ) => photo.caption !== "" ) );
        // Without the controls, the photo fills the screen
        this.chrome.visibilityChangedEvent.subscribe( () => this.resizeSlides( true ) );
        this.viewport.tabIndex = -1;    // Receives the focus: the keyboard acts on the viewer

        this.isOpen = false;
        this.opening = false;
        this.resizeTimer = null;
        this.safeAreaProbe = null;
        this.direction = 1;             // Of the last move: 1 forward, -1 backward
        this.dragAxis = null;           // x: carousel, y: closing, pan: zoomed photo, null: not known yet
        this.decoration = 0;            // Frame padding and photo border, around the image
        this.wheel = { total: 0, locked: false, timer: null };
        this.keyReleases = new Map();   // Key code -> time of its last release

        this.openedEvent = new CEvent();        // The viewer must be displayed: the id of the photo
        this.closedEvent = new CEvent();        // The viewer is closed: the id of the last photo displayed
        this.peekIndexEvent = new CEvent();     // While closing by a swipe down, the index shows through: true / false

        this.carousel.changedEvent.subscribe( ( id ) => this.onChanged( id ) );
        this.carousel.settledEvent.subscribe( () => this.onSettled() );
        this.url.indexRequestedEvent.subscribe( () => this.onClosed() );
        this.url.photoRequestedEvent.subscribe( ( id ) => this.open( id ) );

        this.$previous.on( "click", () => this.previous() );
        this.$next.on( "click", () => this.next() );
        document.addEventListener( "keydown", ( event ) => this.onKeyDown( event ) );
        document.addEventListener( "keyup", ( event ) => this.keyReleases.set( event.code, event.timeStamp ) );
        this.viewport.addEventListener( "wheel", ( event ) => this.onWheel( event ), { passive: false } );
        window.addEventListener( "resize", () => this.onResize() );
    }

    // The thumbnails shown until the photo is loaded: probably in the browser's cache, from the index
    static placeholderSet( p_sets )
    {
        const sets = Object.entries( p_sets ).sort( ( a, b ) => a[ 1 ].height - b[ 1 ].height );
        const set = sets.find( ( [ , box ] ) => box.height >= 240 ) || sets[ sets.length - 1 ];
        return set[ 0 ];
    }

    get current()
    {
        return this.carousel.current;
    }


    //////////////////////////////// OPENING / CLOSING ////////////////////////////////

    open( p_id )
    {
        if( !this.isOpen ) {
            this.isOpen = true;
            this.url.onOpened( p_id );       // First: the photo's entry must follow the index's in the history
            this.openedEvent.fire( p_id );   // The screen is displayed: its size is known
            // With a mouse, the controls disappear after a while; with a finger, a tap hides them.
            // First: the size of the photo depends on them.
            this.opening = true;
            this.chrome.show( window.matchMedia( "(hover: hover)" ).matches );
            this.opening = false;
            this.measure();
            this.carousel.show( p_id );
            this.viewport.focus( { preventScroll: true } );
        }
        else if( p_id !== this.current ) {
            this.carousel.show( p_id );
        }
    }

    // Asked by the user
    close()
    {
        if( this.isOpen && !this.url.close() ) {
            this.onClosed();
        }
        // Otherwise, going back in the history calls onClosed()
    }

    onClosed()
    {
        if( !this.isOpen ) {
            return;
        }
        this.isOpen = false;
        this.resetCloseDrag();
        this.closedEvent.fire( this.current );
    }


    //////////////////////////////// SLIDES ////////////////////////////////

    // Space taken around the image by the skin's frame and border
    measure()
    {
        // A frame in the document, so that the skin applies to it
        const probe = this.createFrame();
        probe.wrapper.style.visibility = "hidden";
        this.viewport.appendChild( probe.wrapper );
        const frameStyle = getComputedStyle( probe.frame );
        const imageStyle = getComputedStyle( probe.image );
        this.inset = ( parseFloat( frameStyle.paddingLeft ) || 0 ) + ( parseFloat( imageStyle.borderLeftWidth ) || 0 );
        this.decoration = 2 * this.inset;
        // The caption's background: the frame's colour, translucent
        const background = /rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:[\s,/]+([\d.]+))?/.exec( frameStyle.backgroundColor );
        if( background && background[ 4 ] !== "0" ) {
            this.caption.style.backgroundColor = "rgba(" + background[ 1 ] + "," + background[ 2 ] + "," + background[ 3 ] + ",0.85)";
        }
        probe.wrapper.remove();
    }

    createFrame()
    {
        const wrapper = document.createElement( "div" );
        wrapper.className = "zoomWrapper";
        const frame = document.createElement( "div" );
        frame.className = "cadrePhoto";
        const image = document.createElement( "img" );
        image.className = "mainPhoto";
        image.alt = "";
        image.draggable = false;
        // Decoded in the background: decoding a large photo when it enters the screen would stop the slide.
        // Safari frees the decoded large photos it does not display: its thumbnail, the background, shows meanwhile.
        image.decoding = "async";
        // Blurs the photo, inside its border, until its file is decoded: its thumbnail is displayed meanwhile
        const veil = document.createElement( "div" );
        veil.className = "photoVeil";
        frame.append( image, veil );
        wrapper.appendChild( frame );
        return { wrapper: wrapper, frame: frame, image: image, veil: veil };
    }

    // The size of a photo on the screen: as large as possible, but not larger than its largest file.
    // p_fullScreen: the size without the controls, whether they are displayed or not.
    fit( p_id, p_fullScreen = false )
    {
        const largest = this.largestSize( p_id );
        const margin = p_fullScreen ? { left: 0, right: 0, top: 0, bottom: 0 } : this.margin();
        const width = Math.max( 1, this.viewport.clientWidth - margin.left - margin.right - this.decoration );
        const height = Math.max( 1, this.viewport.clientHeight - margin.top - margin.bottom - this.decoration );
        const scale = Math.min( width / largest.width, height / largest.height, 1 );
        return { w: Math.round( largest.width * scale ), h: Math.round( largest.height * scale ) };
    }

    // Around the photo: it is centered in the rest of the screen.
    // Never in the parts of the screen the device keeps (a phone's status bar, notch, home bar).
    // While the controls are displayed, the photo is not under the toolbar; on a large screen, it is also
    // away from the edges. It is horizontally centered in the space the toolbar leaves, as its caption is
    // (viewer.css). Below a toolbar at the top, it stays vertically centered in a large screen.
    // Without the controls, it takes all the rest of the screen.
    margin()
    {
        const safe = this.safeArea();
        const x = Math.max( safe.left, safe.right );
        const margin = { left: x, right: x, top: safe.top, bottom: safe.bottom };
        if( this.chrome.visible ) {
            // At the top, or on the left of wide screens (common.css). Its size includes the status bar's, or the notch's.
            const toolbar = this.screen.querySelector( ".toolbar" );
            const box = toolbar ? toolbar.getBoundingClientRect() : { width: 0, height: 0 };
            const onLeft = box.height > box.width;
            const large = this.viewport.clientWidth >= 700 && this.viewport.clientHeight >= 500;
            if( onLeft ) {
                margin.left = Math.max( margin.left, box.width );
                if( large ) {
                    margin.left += 16;
                    margin.right = Math.max( margin.right, 16 );
                    margin.top = Math.max( margin.top, 16 );
                    margin.bottom = Math.max( margin.bottom, 16 );
                }
            }
            else {
                margin.top = Math.max( margin.top, box.height );
                if( large ) {
                    margin.left = Math.max( margin.left, 16 );
                    margin.right = Math.max( margin.right, 16 );
                    margin.bottom = Math.max( margin.bottom, box.height );
                }
            }
        }
        return margin;
    }

    // Places the photo of a slide in the rest of the screen
    place( p_slide )
    {
        const wrapper = p_slide.querySelector( ".zoomWrapper" );
        if( wrapper ) {
            const margin = this.margin();
            wrapper.style.padding = margin.top + "px " + margin.right + "px " + margin.bottom + "px " + margin.left + "px";
            wrapper.querySelector( ".photoVeil" ).style.inset = this.inset + "px";
        }
    }

    // The parts of the screen kept by the device, in CSS pixels (env(safe-area-inset-*))
    safeArea()
    {
        if( !this.safeAreaProbe ) {
            this.safeAreaProbe = document.createElement( "div" );
            // Not fixed: Safari takes the colour of its bars from the fixed elements at the edges of the screen
            this.safeAreaProbe.style.cssText = "position:absolute;top:0;left:0;visibility:hidden;pointer-events:none;" +
                "padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)";
            document.body.appendChild( this.safeAreaProbe );
        }
        const style = getComputedStyle( this.safeAreaProbe );
        return {
            top: parseFloat( style.paddingTop ) || 0,
            right: parseFloat( style.paddingRight ) || 0,
            bottom: parseFloat( style.paddingBottom ) || 0,
            left: parseFloat( style.paddingLeft ) || 0
        };
    }

    largestSize( p_id )
    {
        let largest = { width: 1, height: 1 };
        for( const size of Object.values( this.photos[ p_id - 1 ].sizes ) ) {
            if( size.width > largest.width ) {
                largest = size;
            }
        }
        return largest;
    }

    // CCarousel's renderer: puts a photo in a slide
    fill( p_slide, p_id )
    {
        const same = p_slide.dataset.id === String( p_id );
        p_slide.dataset.id = p_id === null ? "" : p_id;
        if( p_id === null ) {
            p_slide.replaceChildren();
            return;
        }
        // Another photo: a new image. Until its file is loaded, an image keeps displaying its former one.
        let image = p_slide.querySelector( "img.mainPhoto" );
        if( !image || !same ) {
            const elements = this.createFrame();
            p_slide.replaceChildren( elements.wrapper );
            image = elements.image;
        }
        const size = this.fit( p_id );
        image.style.width = size.w + "px";
        image.style.height = size.h + "px";
        this.place( p_slide );
        // The photo if it is in the cache, its thumbnail otherwise.
        // The thumbnail is also the background: it shows while the photo is being decoded.
        const thumbnail = this.thumbnailUrl( p_id );
        image.style.backgroundImage = "url(\"" + thumbnail.replace( /["\\]/g, "\\$&" ) + "\")";
        const cached = this.cache.get( p_id );
        if( cached ) {
            if( image.getAttribute( "src" ) !== cached.url ) {
                image.src = cached.url;
            }
            p_slide.dataset.width = cached.width;
            this.reveal( p_slide, p_id );
        }
        else if( !same || !image.getAttribute( "src" ) ) {
            image.src = thumbnail;
            p_slide.dataset.width = 0;
        }
        // The photo on the screen first, its neighbours after it
        this.loadPhoto( p_slide, p_id, null, p_id === this.carousel.current );
    }

    // The thumbnail displayed until the photo is loaded: the index's if it shows it, in the browser's cache then
    thumbnailUrl( p_id )
    {
        return ( this.thumbnailSource && this.thumbnailSource( p_id ) ) ||
               Defines.THUMBS_PATH + "/" + this.placeholderSet + "/" + this.photos[ p_id - 1 ].filename;
    }

    // The photo's file is decoded: the veil fades out, the sharp photo appears
    reveal( p_slide, p_id )
    {
        const image = p_slide.querySelector( "img.mainPhoto" );
        const veil = p_slide.querySelector( ".photoVeil" );
        const src = image.src;
        image.decode().catch( () => {} ).then( () => {
            if( p_slide.dataset.id === String( p_id ) && image.src === src && image.isConnected ) {
                veil.classList.add( "veilOff" );
            }
        } );
    }

    // The file of a photo suited to its size on the screen without the controls:
    // displaying them or not never loads another file
    fileFor( p_id )
    {
        this.strategy.setSpace( this.fit( p_id, true ) );
        const file = this.strategy.getImage( p_id );
        return { id: p_id, set: file.set, url: file.url, width: file.size.w };
    }

    // Loads the photo's file suited to its size on the screen, and displays it when ready.
    // p_displayed: the photo is on the screen, its file is loaded before any other one. Otherwise, it is the
    // first file loaded after it. A slide never gets a smaller file than the one it has.
    loadPhoto( p_slide, p_id, p_file, p_displayed = true )
    {
        const file = p_file || this.fileFor( p_id );
        if( parseInt( p_slide.dataset.width, 10 ) >= file.width ) {
            return;
        }
        const loaded = p_displayed ? this.loader.load( file ) : this.loader.loadSoon( file );
        loaded.then( ( entry ) => {
            if( p_slide.dataset.id === String( p_id ) && entry.width > parseInt( p_slide.dataset.width, 10 ) ) {
                p_slide.dataset.width = entry.width;
                p_slide.querySelector( "img.mainPhoto" ).src = entry.url;
                this.reveal( p_slide, p_id );
            }
        } ).catch( ( error ) => {
            if( error.message !== "cancelled" ) {
                TOOLS.trace( error.message );
            }
        } );
    }

    onResize()
    {
        if( !this.isOpen ) {
            return;
        }
        this.measure();
        this.zoom.reset( 0 );
        this.carousel.layout();
        this.carousel.setOffset( 0, 0 );
        this.resizeSlides( false );
    }

    // Sizes the photos to the space they have. A zoomed photo keeps its size until it is zoomed out.
    resizeSlides( p_animated )
    {
        if( !this.isOpen || this.opening ) {
            return;
        }
        clearTimeout( this.resizeTimer );
        this.screen.classList.toggle( "photoResizing", p_animated );
        if( p_animated ) {
            this.resizeTimer = setTimeout( () => this.screen.classList.remove( "photoResizing" ), 400 );
        }
        for( const slide of this.carousel.slides ) {
            const id = parseInt( slide.dataset.id, 10 );
            if( !id || ( this.zoom.zoomed && slide === this.carousel.currentSlide ) ) {
                continue;
            }
            const size = this.fit( id );
            const image = slide.querySelector( "img.mainPhoto" );
            image.style.width = size.w + "px";
            image.style.height = size.h + "px";
            this.place( slide );
            this.loadPhoto( slide, id, null, slide === this.carousel.currentSlide );
        }
    }

    // The current photo changed
    onChanged( p_id )
    {
        if( this.isOpen ) {
            this.url.onChanged( p_id );
        }
        this.loader.update( p_id, this.direction );
        // The photo now on the screen comes before everything else, even if it was loading as a neighbour
        for( const slide of this.carousel.slides ) {
            if( slide.dataset.id === String( p_id ) ) {
                this.loadPhoto( slide, p_id );
            }
        }
        this.$previous.toggleClass( "navHidden", p_id <= 1 );
        this.$next.toggleClass( "navHidden", p_id >= this.photos.length );
        const caption = this.photos[ p_id - 1 ].caption;
        this.caption.innerHTML = caption;
        this.caption.hidden = ( caption === "" );
    }


    // The carousel is at rest: the photos which left the screen are not zoomed anymore
    onSettled()
    {
        const current = this.carousel.currentSlide.querySelector( ".zoomWrapper" );
        if( this.zoom.wrapper !== current ) {
            this.zoom.reset( 0 );
            this.zoom.wrapper = null;
        }
        for( const slide of this.carousel.slides ) {
            const wrapper = slide.querySelector( ".zoomWrapper" );
            if( wrapper && wrapper !== current ) {
                wrapper.style.transition = "none";
                wrapper.style.transform = "";
            }
        }
    }


    //////////////////////////////// NAVIGATION ////////////////////////////////

    next()
    {
        this.direction = 1;
        this.carousel.next();
    }

    previous()
    {
        this.direction = -1;
        this.carousel.previous();
    }

    goTo( p_id )
    {
        const id = Math.max( 1, Math.min( this.photos.length, p_id ) );
        if( id === this.current + 1 ) {
            this.next();
        }
        else if( id === this.current - 1 ) {
            this.previous();
        }
        else if( id !== this.current ) {
            this.direction = id > this.current ? 1 : -1;
            this.carousel.show( id );
        }
    }

    // A worn key bounces: pressed once, it is released and pressed again within about 30 ms, which would skip
    // a photo. A finger takes more than 100 ms. A key held down is not concerned: its presses are repeats.
    isBounce( p_event )
    {
        return !p_event.repeat && p_event.code !== "" && this.keyReleases.has( p_event.code ) &&
               p_event.timeStamp - this.keyReleases.get( p_event.code ) < CViewer.BOUNCE_DELAY;
    }

    onKeyDown( p_event )
    {
        if( !this.isOpen || p_event.ctrlKey || p_event.altKey || p_event.metaKey ) {
            return;
        }
        // Space and Enter belong to the focused button
        if( ( p_event.key === " " || p_event.key === "Enter" ) && p_event.target.closest( "button, a, [role=button]" ) ) {
            return;
        }
        if( this.isBounce( p_event ) ) {
            p_event.preventDefault();
            return;
        }
        switch( p_event.key ) {
            case "ArrowRight":
            case "PageDown":
            case " ":
                this.next();
                break;
            case "ArrowLeft":
            case "PageUp":
                this.previous();
                break;
            case "Home":
                this.goTo( 1 );
                break;
            case "End":
                this.goTo( this.photos.length );
                break;
            case "Escape":
                // Zoomed: back to the whole photo first
                if( this.zoom.zoomed ) {
                    this.zoom.reset( CZoomPan.DURATION );
                }
                else {
                    this.close();
                }
                break;
            case "+":
            case "=":
                this.attachZoom();
                this.zoom.zoomBy( 1.5 );
                break;
            case "-":
                this.attachZoom();
                this.zoom.zoomBy( 1 / 1.5 );
                break;
            case "0":
                this.zoom.reset( CZoomPan.DURATION );
                break;
            case "c":
            case "C":
                this.chrome.toggleCaption();
                break;
            default:
                return;
        }
        p_event.preventDefault();
    }

    // With Ctrl, or a trackpad's pinch: zoom. On a zoomed photo: moves it.
    // Otherwise, a wheel or a trackpad changes the photo: once per gesture.
    onWheel( p_event )
    {
        p_event.preventDefault();
        if( p_event.ctrlKey ) {
            this.attachZoom();
            this.zoom.zoomTo( this.zoom.scale * Math.exp( -p_event.deltaY * 0.01 ), p_event.clientX, p_event.clientY, 0 );
            return;
        }
        if( this.zoom.zoomed ) {
            this.zoom.panBy( p_event.deltaX, p_event.deltaY );
            return;
        }
        const wheel = this.wheel;
        clearTimeout( wheel.timer );
        wheel.timer = setTimeout( () => { wheel.locked = false; wheel.total = 0; }, 250 );
        if( wheel.locked ) {
            return;
        }
        wheel.total += Math.abs( p_event.deltaX ) > Math.abs( p_event.deltaY ) ? p_event.deltaX : p_event.deltaY;
        if( Math.abs( wheel.total ) > 40 ) {
            wheel.locked = true;
            if( wheel.total > 0 ) { this.next(); } else { this.previous(); }
        }
    }


    //////////////////////////////// GESTURES ////////////////////////////////

    // The zoom applies to the current photo
    attachZoom()
    {
        const slide = this.carousel.currentSlide;
        const wrapper = slide.querySelector( ".zoomWrapper" );
        if( wrapper ) {
            const id = parseInt( slide.dataset.id, 10 );
            const displayed = slide.querySelector( "img.mainPhoto" ).offsetWidth || 1;
            // Up to twice the size of the largest file, in device pixels
            this.zoom.attach( wrapper, 2 * this.largestSize( id ).width / ( displayed * ( window.devicePixelRatio || 1 ) ) );
        }
    }

    // A zoom ended: a larger file is loaded if the displayed one is not detailed enough
    onZoomed( p_scale )
    {
        const slide = this.carousel.currentSlide;
        const id = parseInt( slide.dataset.id, 10 );
        if( p_scale <= 1.01 ) {
            // Back to the whole photo: the size it should have now
            this.resizeSlides( true );
            return;
        }
        if( !id ) {
            return;
        }
        const needed = slide.querySelector( "img.mainPhoto" ).offsetWidth * p_scale * ( window.devicePixelRatio || 1 );
        const photo = this.photos[ id - 1 ];
        const sets = Object.entries( photo.sizes ).sort( ( a, b ) => a[ 1 ].width - b[ 1 ].width );
        const [ set, size ] = sets.find( ( [ , size ] ) => size.width >= needed ) || sets[ sets.length - 1 ];
        this.loadPhoto( slide, id, { id: id, set: set, url: Defines.IMAGES_PATH + "/" + set + "/" + photo.filename, width: size.width } );
    }

    // A tap with a finger shows or hides the controls. A click does nothing.
    tap( p_x, p_y, p_pointerType )
    {
        if( p_pointerType !== "mouse" ) {
            this.chrome.toggle();
        }
    }

    doubleTap( p_x, p_y )
    {
        this.attachZoom();
        this.zoom.toggle( p_x, p_y );
    }

    pinchStart( p_cx, p_cy )
    {
        this.attachZoom();
        this.zoom.pinchStart( p_cx, p_cy );
    }

    pinch( p_scale, p_cx, p_cy )
    {
        this.zoom.pinch( p_scale, p_cx, p_cy );
    }

    pinchEnd()
    {
        this.zoom.pinchEnd();
    }

    dragStart()
    {
        this.attachZoom();
        this.dragAxis = null;
        if( this.zoom.zoomed ) {
            this.dragAxis = "pan";
            this.zoom.panStart();
        }
        return true;
    }

    drag( p_dx, p_dy )
    {
        if( this.dragAxis === "pan" ) {
            // Past the photo's edge, the carousel moves
            const overflow = this.zoom.pan( p_dx, p_dy );
            if( overflow !== 0 || this.carousel.offset !== 0 ) {
                this.carousel.drag( overflow );
            }
            return;
        }
        if( this.dragAxis === null ) {
            // Horizontal: another photo. Down: closing.
            this.dragAxis = ( Math.abs( p_dx ) >= Math.abs( p_dy ) || p_dy < 0 ) ? "x" : "y";
            if( this.dragAxis === "y" ) {
                this.peekIndexEvent.fire( true );
            }
        }
        if( this.dragAxis === "x" ) {
            this.carousel.drag( p_dx );
        }
        else {
            this.closeDrag( Math.max( 0, p_dy ) );
        }
    }

    dragEnd( p_dx, p_dy, p_vx, p_vy )
    {
        if( this.dragAxis === "pan" ) {
            if( this.carousel.offset !== 0 ) {
                this.zoom.panEnd( 0, 0 );
                this.direction = this.carousel.offset < 0 ? 1 : -1;
                this.carousel.release( p_vx );
            }
            else {
                this.zoom.panEnd( p_vx, p_vy );
            }
        }
        else if( this.dragAxis === "x" ) {
            this.direction = p_dx < 0 ? 1 : -1;
            this.carousel.release( p_vx );
        }
        else if( this.dragAxis === "y" ) {
            if( p_dy > this.viewport.clientHeight * 0.18 || p_vy > 0.6 ) {
                this.close();
            }
            else {
                this.resetCloseDrag( true );
            }
        }
        this.dragAxis = null;
    }

    // The photo follows the finger down, the index shows through
    closeDrag( p_dy )
    {
        const progress = Math.min( 1, p_dy / this.viewport.clientHeight );
        const wrapper = this.carousel.currentSlide.querySelector( ".zoomWrapper" );
        if( wrapper ) {
            wrapper.style.transition = "none";
            wrapper.style.transform = "translate3d(0," + p_dy + "px,0) scale(" + ( 1 - progress * 0.25 ) + ")";
        }
        this.screen.style.transition = "none";
        this.screen.style.opacity = String( 1 - progress * 0.8 );
    }

    resetCloseDrag( p_animated )
    {
        const transition = p_animated ? "var(--ezwg-transition)" : "none";
        const wrapper = this.carousel.currentSlide.querySelector( ".zoomWrapper" );
        if( wrapper ) {
            wrapper.style.transition = p_animated ? "transform " + transition : "none";
            wrapper.style.transform = "";
        }
        this.screen.style.transition = p_animated ? "opacity " + transition : "none";
        this.screen.style.opacity = "";
        if( p_animated ) {
            setTimeout( () => { if( this.isOpen ) { this.peekIndexEvent.fire( false ); } }, 300 );
        }
    }
}
