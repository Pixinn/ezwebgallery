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

// What is over the photo in the viewer: the toolbar, the arrows and the caption.
// With a mouse, they appear when it moves and disappear when it stays still. With a finger, a tap
// shows or hides them. The caption has its own switch, remembered by the browser.
class CChrome
{
    static get IDLE_DELAY() { return 1500; }
    static get STORAGE_KEY() { return "ezwg.captionHidden"; }

    constructor( p_$screen, p_hasCaptions )
    {
        this.screen = p_$screen[ 0 ];
        this.timer = null;
        this.hovered = false;       // The mouse is over a control: they stay
        this.captionHidden = CChrome.load();
        this.captionToggledEvent = new CEvent();
        this.visibilityChangedEvent = new CEvent();     // The controls appeared or disappeared: true / false

        // The caption's switch, in the viewer's toolbar, before the EZWebGallery link
        const $toolbar = p_$screen.children( ".toolbar" );
        // Drawn like the skin's buttons, in their colour: white or black
        const colour = /_black_/.test( $toolbar.find( "img" ).attr( "src" ) || "" ) ? "black" : "white";
        this.$captionButton = $( '<li class="toolbarCaption"><img src="resources/images/toolbar_icon_' + colour + '_caption.svg" ' +
            'class="button_caption" role="button" tabindex="0" title="Caption (C)" aria-label="Caption" alt="Caption"></li>' );
        const $last = $toolbar.children( "li" ).last();
        if( $last.length ) {
            $last.before( this.$captionButton );
        }
        else {
            $toolbar.append( this.$captionButton );
        }
        this.$captionButton.toggle( p_hasCaptions )
                           .find( "img" ).on( "click", () => this.toggleCaption() )
                                         .on( "keydown", ( event ) => {
                                             if( event.key === "Enter" || event.key === " " ) {
                                                 event.preventDefault();
                                                 event.stopPropagation();
                                                 this.toggleCaption();
                                             }
                                         } );
        this.applyCaption();

        // The controls stay while the mouse is over them
        p_$screen.on( "mouseenter", ".toolbar, .navButton, .photoCaption", () => { this.hovered = true; this.show(); } )
                 .on( "mouseleave", ".toolbar, .navButton, .photoCaption", () => { this.hovered = false; this.show(); } );
        p_$screen.on( "pointermove", ( event ) => {
            if( event.originalEvent.pointerType === "mouse" ) {
                this.show();
            }
        } );
        // A control receiving the keyboard focus is shown
        p_$screen.on( "focusin", ".toolbar, .navButton", () => this.show( false ) );
    }

    static load()
    {
        try { return window.localStorage.getItem( CChrome.STORAGE_KEY ) === "1"; }
        catch( e ) { return false; }  // Storage forbidden
    }

    static save( p_hidden )
    {
        try { window.localStorage.setItem( CChrome.STORAGE_KEY, p_hidden ? "1" : "0" ); }
        catch( e ) { /* Not remembered */ }
    }

    get visible()
    {
        return !this.screen.classList.contains( "chromeHidden" );
    }

    // Shows the controls. p_autoHide: they disappear after a while, unless the mouse is over them.
    show( p_autoHide = true )
    {
        clearTimeout( this.timer );
        if( !this.visible ) {
            this.screen.classList.remove( "chromeHidden" );
            this.visibilityChangedEvent.fire( true );
        }
        if( p_autoHide && !this.hovered ) {
            this.timer = setTimeout( () => this.hide(), CChrome.IDLE_DELAY );
        }
    }

    hide()
    {
        clearTimeout( this.timer );
        // Not while a control has the keyboard focus
        if( this.screen.querySelector( ".toolbar :focus-visible, .navButton:focus-visible" ) ) {
            return;
        }
        if( this.visible ) {
            this.screen.classList.add( "chromeHidden" );
            this.visibilityChangedEvent.fire( false );
        }
    }

    // A tap with a finger
    toggle()
    {
        if( this.visible ) {
            this.hide();
        }
        else {
            this.show( false );
        }
    }

    toggleCaption()
    {
        this.captionHidden = !this.captionHidden;
        CChrome.save( this.captionHidden );
        this.applyCaption();
        this.captionToggledEvent.fire( !this.captionHidden );
    }

    applyCaption()
    {
        this.screen.classList.toggle( "captionHidden", this.captionHidden );
        this.$captionButton.find( "img" ).attr( "aria-pressed", String( !this.captionHidden ) );
    }
}
