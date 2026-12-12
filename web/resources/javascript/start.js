/*
 *  EZWebGallery:
 *  Copyright (C) 2011 The EZWebGallery Dev Team <dev@ezwebgallery.org>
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
