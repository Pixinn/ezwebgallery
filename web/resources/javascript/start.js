/*
 *  EZWebGallery:
 *  Copyright (C) 2011 The EZWebGallery Dev Team <https://github.com/Pixinn/ezwebgallery>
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

// Entry point. This file comes last in ezwg-min.js: every module is defined when it runs.
// It reads two globals, written by EZWebGallery when generating the gallery:
//   g_properties (resources/parameters.json): the photos and the gallery's settings
//   g_toolbar (resources/javascript/Toolbar.js): the optional toolbar buttons

const Defines = {
    THUMBS_PATH: "thumbnails",
    IMAGES_PATH: "images"
};

const TOOLS = {
    // Traces a message in the console
    trace: function( p_log ) {
        console.log( Date.now() + ": " + p_log );
    }
};


// The sizes the viewer works with, in CSS pixels, in a panel over the page
function showLayout( p_viewer )
{
    const panel = document.createElement( "pre" );
    panel.style.cssText = "position:fixed;left:4px;top:40%;z-index:10000;margin:0;padding:4px;font:11px/1.3 monospace;" +
        "color:#0f0;background:rgba(0,0,0,0.75);pointer-events:none;white-space:pre";
    document.body.appendChild( panel );
    const rect = ( p_element ) => {
        if( !p_element ) {
            return "-";
        }
        const r = p_element.getBoundingClientRect();
        return Math.round( r.top ) + ".." + Math.round( r.bottom ) + " (" + Math.round( r.width ) + "x" + Math.round( r.height ) + ")";
    };
    const update = () => {
        const safe = p_viewer.safeArea();
        const margin = p_viewer.margin();
        const visual = window.visualViewport;
        const slide = p_viewer.carousel.currentSlide;
        const script = document.querySelector( "script[src*='ezwg-min.js']" );
        // The photo displayed, the one of the url, and the photos of the carousel's slides
        const current = p_viewer.isOpen ? p_viewer.current : null;
        const photo = current ? current + " " + p_viewer.photos[ current - 1 ].filename : "-";
        panel.textContent = [
            "photo " + photo,
            "url " + ( window.location.hash || "-" ) + " history " + history.length,
            "slides " + p_viewer.carousel.ids.map( ( id ) => id === null ? "-" : id ).join( " " ),
            "script " + ( script ? script.getAttribute( "src" ).split( "?" )[ 1 ] || "no version" : "-" ),
            "window " + window.innerWidth + "x" + window.innerHeight + " dpr " + window.devicePixelRatio,
            "visual " + ( visual ? Math.round( visual.width ) + "x" + Math.round( visual.height ) + " +" + Math.round( visual.offsetTop ) : "-" ),
            "html " + document.documentElement.clientWidth + "x" + document.documentElement.clientHeight,
            "screen " + rect( p_viewer.screen ),
            "viewport " + rect( p_viewer.viewport ),
            "toolbar " + rect( p_viewer.screen.querySelector( ".toolbar" ) ),
            "safe t" + safe.top + " r" + safe.right + " b" + safe.bottom + " l" + safe.left,
            "margin t" + Math.round( margin.top ) + " r" + Math.round( margin.right ) + " b" + Math.round( margin.bottom ) + " l" + Math.round( margin.left ) +( p_viewer.chrome.visible ? "" : " (no controls)" ),
            "frame " + rect( slide && slide.querySelector( ".cadrePhoto" ) )
        ].join( "\n" );
    };
    update();
    setInterval( update, 500 );
    // At once when the photo or the url changes
    p_viewer.carousel.changedEvent.subscribe( () => setTimeout( update, 0 ) );
    window.addEventListener( "popstate", () => setTimeout( update, 0 ) );
}

$( function()
{
    const properties = g_properties;
    const toolbarButtons = ( typeof g_toolbar !== "undefined" ) ? g_toolbar : { fullscreen: false };

    const fullscreen = new CFullscreen();
    const toolbar = new CToolbar( toolbarButtons, fullscreen );

    const screenIndex = new CScreen( $( "#screenIndex" ) );
    const screenPhoto = new CScreen( $( "#screenPhoto" ) );
    const deck = new CScreenDeck( [ screenIndex, screenPhoto ] );

    screenIndex.shownEvent.subscribe( () => toolbar.enableIndexButton( false ) );
    screenPhoto.shownEvent.subscribe( () => toolbar.enableIndexButton( true ) );
    toolbar.indexRequestedEvent.subscribe( () => deck.show( screenIndex ) );

    // Right click on the photos, unless the gallery allows it
    if( !properties.photos.technical.rightClickEnabled ) {
        screenPhoto.$handle.on( "contextmenu", ( event ) => event.preventDefault() );
    }

    TOOLS.trace( "EZWebGallery: " + properties.photos.list.length + " photos" );

    // The index
    const index = new CIndexView( properties, $( "#indexScroller" ), $( "#thumbnails" ) );
    screenIndex.shownEvent.subscribe( () => index.render() );

    // The viewer
    const url = new CUrl( properties.photos.list.length );
    const viewer = new CViewer( properties, screenPhoto.$handle, url );
    index.thumbnailClickedEvent.subscribe( ( id ) => viewer.open( id ) );
    viewer.thumbnailSource = ( id ) => index.thumbnailUrl( id );
    toolbar.indexRequestedEvent.subscribe( () => viewer.close() );
    viewer.openedEvent.subscribe( () => deck.show( screenPhoto ) );
    viewer.closedEvent.subscribe( ( id ) => {
        deck.show( screenIndex );
        toolbar.enableIndexButton( false );  // Not done by deck.show() if the index was showing through
        index.show( id );
    } );
    // Closing by a swipe down: the index shows through the viewer
    viewer.peekIndexEvent.subscribe( ( visible ) => {
        screenIndex.$handle.prop( "hidden", !visible );
        if( visible ) {
            index.render();
        }
    } );

    // For debugging, from the browser's console
    window.EZWG = { properties: properties, index: index, viewer: viewer };
    // and on a phone: the page's address followed by ?debug displays the sizes the viewer works with
    if( /[?&]debug\b/.test( location.search ) ) {
        showLayout( viewer );
    }

    deck.show( screenIndex );
    toolbar.enableIndexButton( false );
    index.render();

    // A link to a photo: the index comes first in the history, Back leads to it
    const linkedPhoto = url.idFromHash();
    if( linkedPhoto !== null ) {
        url.replaceWithIndex();
        viewer.open( linkedPhoto );
    }
} );
