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

// The index page: all the thumbnails, in rows filling the width (CJustifiedLayout).
// The layout is computed from the photos' sizes, before any thumbnail is loaded. Only the rows
// around the visible ones are in the document: the page scrolls smoothly whatever the number of photos.
// Photo ids are 1-based, as everywhere else; tile indexes are 0-based.
class CIndexView
{
    // p_$scroller: the scrolling screen; p_$container: the element receiving the tiles
    constructor( p_properties, p_$scroller, p_$container )
    {
        this.photos = p_properties.photos.list;
        const thumbnails = p_properties.index.thumbnails;
        this.rowHeight = thumbnails.rowHeight;
        // Each tile has the skin's spacing (.thumbBox border) and the thumbnail's border (.thumbBox img)
        this.decoration = 2 * ( thumbnails.gap + thumbnails.border );
        this.border = thumbnails.border;
        // Thumbnail sets, from the lowest to the highest
        this.sets = Object.entries( thumbnails.sets )
                          .map( ( [ name, box ] ) => ( { name: name, width: box.width, height: box.height } ) )
                          .sort( ( a, b ) => a.height - b.height );
        this.ratios = this.photos.map( CIndexView.ratio );

        this.scroller = p_$scroller[ 0 ];
        this.container = p_$container[ 0 ];
        this.layout = null;
        this.layoutWidth = 0;
        this.tiles = new Map();         // index -> rendered tile
        this.renderRequested = false;

        this.thumbnailClickedEvent = new CEvent();

        this.bindEvents();
    }

    // Width / height of a photo, from its largest set
    static ratio( p_photo )
    {
        const size = p_photo.sizes.res1 || Object.values( p_photo.sizes )[ 0 ];
        return ( size && size.height > 0 ) ? size.width / size.height : 1.5;
    }

    bindEvents()
    {
        this.scroller.addEventListener( "scroll", () => this.requestRender(), { passive: true } );

        // The width changes with the window, the orientation, the scrollbar...
        // The screen is observed too: beyond the maximum width, the thumbnails do not change but their frame does.
        const observer = new ResizeObserver( () => this.onResized() );
        observer.observe( this.container );
        observer.observe( this.scroller );

        // A plain click opens the viewer. With a modifier, the link (#PhotoN) opens in a new tab or window.
        $( this.container ).on( "click", "a.thumbBox", ( event ) => {
            if( event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey ) {
                event.preventDefault();
                this.thumbnailClickedEvent.fire( parseInt( event.currentTarget.dataset.index, 10 ) + 1 );
            }
        } );

        $( this.container ).on( "keydown", "a.thumbBox", ( event ) => this.onKeyDown( event ) );
    }


    //////////////////////////////// LAYOUT ////////////////////////////////

    // How small the thumbnails get before the rows are rearranged with fewer of them
    static get MIN_SCALE() { return 0.75; }
    // Phones: smaller thumbnails, more of them on a row.
    // Decided by the screen, not the window: a narrow window on a desktop keeps the steps of MIN_SCALE.
    static get PHONE_SCREEN() { return 600; }
    static get PHONE_SCALE() { return 0.6; }
    static isPhone()
    {
        return Math.min( window.screen.width, window.screen.height ) < CIndexView.PHONE_SCREEN;
    }

    // The targeted height of a row.
    // The thumbnails are laid out for a reference width: the index's maximum width (CSS), or smaller ones,
    // each one MIN_SCALE times the previous one. Narrower than its reference, the layout keeps the same
    // rows and shrinks with the width. Below MIN_SCALE, the next reference width gives fewer thumbnails
    // per row, at their full size again.
    targetRowHeight( p_width )
    {
        const base = CIndexView.isPhone() ? this.rowHeight * CIndexView.PHONE_SCALE : this.rowHeight;
        let reference = parseFloat( getComputedStyle( this.container ).maxWidth ) || p_width;
        while( reference * CIndexView.MIN_SCALE >= p_width && reference > 1 ) {
            reference *= CIndexView.MIN_SCALE;
        }
        // Keeping the ratio width / row height of the reference: the same rows, scaled
        return Math.round( base * Math.min( 1, p_width / reference ) );
    }

    // Room enough around the thumbnails at their maximum width: they are shown on a card, as in the former
    // galleries, with the skin's mosaic background and border, over the index's background.
    static get CARD_ROOM() { return 160; }

    updateFrame()
    {
        const maxWidth = parseFloat( getComputedStyle( this.container ).maxWidth );
        const wide = maxWidth > 0 && this.scroller.clientWidth >= maxWidth + CIndexView.CARD_ROOM;
        this.scroller.classList.toggle( "wide", wide );
    }

    // Recomputes the layout if the width changed. Returns false if the index is not displayed.
    updateLayout()
    {
        this.updateFrame();
        const width = this.container.clientWidth;
        if( width === 0 ) {
            return false;   // Hidden
        }
        if( width !== this.layoutWidth || this.layout === null )
        {
            this.layoutWidth = width;
            this.layout = CJustifiedLayout.compute( this.ratios, width, this.targetRowHeight( width ), this.decoration );
            this.container.style.height = this.layout.height + "px";
            // Every tile is at a new place
            for( const tile of this.tiles.values() ) {
                tile.remove();
            }
            this.tiles.clear();
        }
        return true;
    }

    onResized()
    {
        this.updateFrame();
        if( this.container.clientWidth === this.layoutWidth || this.container.clientWidth === 0 ) {
            return;
        }
        // The first visible photo stays where it is on the screen, as much as possible
        const anchor = this.firstVisibleIndex();
        let offset = 0;
        if( anchor !== null ) {
            const row = this.layout.rows[ this.rowOf( anchor ) ];
            offset = ( this.scroller.scrollTop - this.containerTop() - row.top ) / row.height; // In the row, from 0 to 1
        }
        this.updateLayout();
        // Not before the first row: the title is visible
        if( anchor !== null && this.scroller.scrollTop > this.containerTop() ) {
            const row = this.layout.rows[ this.rowOf( anchor ) ];
            this.scroller.scrollTop = this.containerTop() + row.top + offset * row.height;
        }
        this.render();
    }


    //////////////////////////////// RENDERING ////////////////////////////////

    requestRender()
    {
        if( !this.renderRequested ) {
            this.renderRequested = true;
            requestAnimationFrame( () => {
                this.renderRequested = false;
                this.render();
            } );
        }
    }

    // Top of the container in the scrolling screen's content
    containerTop()
    {
        return this.container.getBoundingClientRect().top - this.scroller.getBoundingClientRect().top + this.scroller.scrollTop;
    }

    // Index of the row at a vertical position in the container (binary search)
    rowAt( p_y )
    {
        const rows = this.layout.rows;
        let low = 0;
        let high = rows.length - 1;
        while( low < high ) {
            const middle = ( low + high + 1 ) >> 1;
            if( rows[ middle ].top <= p_y ) {
                low = middle;
            }
            else {
                high = middle - 1;
            }
        }
        return low;
    }

    // Index of the row containing a tile
    rowOf( p_index )
    {
        const rows = this.layout.rows;
        let low = 0;
        let high = rows.length - 1;
        while( low < high ) {
            const middle = ( low + high + 1 ) >> 1;
            if( rows[ middle ].first <= p_index ) {
                low = middle;
            }
            else {
                high = middle - 1;
            }
        }
        return low;
    }

    firstVisibleIndex()
    {
        if( this.layout === null || this.layout.rows.length === 0 ) {
            return null;
        }
        const y = this.scroller.scrollTop - this.containerTop();
        return this.layout.rows[ this.rowAt( Math.max( 0, y ) ) ].first;
    }

    // Puts the tiles of the rows around the visible ones in the document, and removes the others
    render()
    {
        if( !this.updateLayout() || this.layout.rows.length === 0 ) {
            return;
        }
        const viewport = this.scroller.clientHeight;
        const y = this.scroller.scrollTop - this.containerTop();
        const firstRow = this.rowAt( Math.max( 0, y - viewport ) );
        const lastRow = this.rowAt( Math.max( 0, y + 2 * viewport ) );
        const first = this.layout.rows[ firstRow ].first;
        const last = this.layout.rows[ lastRow ].last;

        for( const [ index, tile ] of this.tiles ) {
            if( index < first || index > last ) {
                tile.remove();
                this.tiles.delete( index );
            }
        }

        // The visible rows first: their thumbnails are requested first
        const visibleRow = this.rowAt( Math.max( 0, y ) );
        const order = [];
        for( let row = visibleRow; row <= lastRow; row++ ) { order.push( row ); }
        for( let row = visibleRow - 1; row >= firstRow; row-- ) { order.push( row ); }
        const fragment = document.createDocumentFragment();
        for( const rowIndex of order ) {
            const row = this.layout.rows[ rowIndex ];
            for( const placement of row.tiles ) {
                if( !this.tiles.has( placement.index ) ) {
                    const tile = this.createTile( placement, row );
                    this.tiles.set( placement.index, tile );
                    fragment.appendChild( tile );
                }
            }
        }
        this.container.appendChild( fragment );
    }

    createTile( p_placement, p_row )
    {
        const index = p_placement.index;
        const photo = this.photos[ index ];

        const tile = document.createElement( "a" );
        tile.className = "thumbBox";
        tile.href = "#Photo" + ( index + 1 );
        tile.dataset.index = index;
        tile.style.left = p_placement.left + "px";
        tile.style.top = p_row.top + "px";
        tile.style.width = p_placement.width + "px";
        tile.style.height = p_row.height + "px";

        const image = document.createElement( "img" );
        image.alt = "";
        image.draggable = false;
        image.decoding = "async";
        image.src = Defines.THUMBS_PATH + "/" + this.chooseSet( index, p_row.imageHeight ).name + "/" + photo.filename;
        tile.appendChild( image );
        return tile;
    }

    // The lowest thumbnail set at least as high as the displayed image, in device pixels
    chooseSet( p_index, p_imageHeight )
    {
        const needed = ( p_imageHeight - 2 * this.border ) * ( window.devicePixelRatio || 1 );
        const ratio = this.ratios[ p_index ];
        for( const set of this.sets ) {
            // A thumbnail fits in its set's box: a panorama is limited by the box's width
            if( Math.min( set.height, set.width / ratio ) >= needed ) {
                return set;
            }
        }
        return this.sets[ this.sets.length - 1 ];
    }


    // The url of the thumbnail displayed for a photo, or null if its tile is not rendered. p_id is 1-based.
    thumbnailUrl( p_id )
    {
        const tile = this.tiles.get( p_id - 1 );
        const image = tile && tile.querySelector( "img" );
        return image ? image.currentSrc || image.src : null;
    }

    //////////////////////////////// NAVIGATION ////////////////////////////////

    // Scrolls to a photo's thumbnail, if not entirely visible, and highlights it. p_id is 1-based.
    show( p_id )
    {
        if( !this.updateLayout() ) {
            return;
        }
        const index = p_id - 1;
        this.scrollToTile( index, true );
        const tile = this.tiles.get( index );
        if( tile ) {
            tile.classList.remove( "highlight" );
            void tile.offsetWidth;  // Restarts the animation
            tile.classList.add( "highlight" );
            // The keyboard goes on from there
            tile.focus( { preventScroll: true } );
        }
    }

    // Makes a tile visible and renders it. p_center: centers it in the screen if it is not visible.
    scrollToTile( p_index, p_center )
    {
        const row = this.layout.rows[ this.rowOf( p_index ) ];
        const top = this.containerTop() + row.top;
        const viewTop = this.scroller.scrollTop;
        const viewHeight = this.scroller.clientHeight;
        if( top < viewTop || top + row.height > viewTop + viewHeight ) {
            if( p_center ) {
                this.scroller.scrollTop = top - ( viewHeight - row.height ) / 2;
            }
            else if( top < viewTop ) {
                this.scroller.scrollTop = top;
            }
            else {
                this.scroller.scrollTop = top + row.height - viewHeight;
            }
        }
        this.render();
    }

    focusTile( p_index )
    {
        const index = Math.max( 0, Math.min( this.photos.length - 1, p_index ) );
        this.scrollToTile( index, false );
        const tile = this.tiles.get( index );
        if( tile ) {
            tile.focus( { preventScroll: true } );
        }
    }

    // Arrows move between the thumbnails. Enter opens the photo: the tiles are links.
    onKeyDown( p_event )
    {
        const index = parseInt( p_event.currentTarget.dataset.index, 10 );
        let target = null;
        switch( p_event.key ) {
            case "ArrowLeft":  target = index - 1; break;
            case "ArrowRight": target = index + 1; break;
            case "ArrowUp":    target = this.verticalNeighbour( index, -1 ); break;
            case "ArrowDown":  target = this.verticalNeighbour( index, 1 ); break;
            case "Home":       target = 0; break;
            case "End":        target = this.photos.length - 1; break;
            default: return;
        }
        p_event.preventDefault();
        this.focusTile( target );
    }

    // The tile of the row above or below whose center is the closest to the tile's center
    verticalNeighbour( p_index, p_direction )
    {
        const rows = this.layout.rows;
        const rowIndex = this.rowOf( p_index );
        const targetRow = rowIndex + p_direction;
        if( targetRow < 0 || targetRow >= rows.length ) {
            return p_index;
        }
        const tile = rows[ rowIndex ].tiles.find( ( t ) => t.index === p_index );
        const center = tile.left + tile.width / 2;
        let best = rows[ targetRow ].tiles[ 0 ];
        for( const candidate of rows[ targetRow ].tiles ) {
            if( Math.abs( candidate.left + candidate.width / 2 - center ) < Math.abs( best.left + best.width / 2 - center ) ) {
                best = candidate;
            }
        }
        return best.index;
    }
}
