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

// The buttons of the toolbars. Each screen has its own toolbar, with the same buttons.
// p_buttons: the optional buttons enabled when generating the gallery (g_toolbar, from Toolbar.js).
class CToolbar
{
    constructor( p_buttons, p_fullscreen )
    {
        this.fullscreen = p_fullscreen;
        this.indexRequestedEvent = new CEvent();

        this.$buttonsIndex = $( ".button_browse" );
        this.$buttonsFullscreen = $( ".button_screen" );

        this.$buttonsIndex.attr( { role: "button", tabindex: "0", title: "Index" } )
                          .on( "click", ( event ) => {
                              if( !$( event.currentTarget ).hasClass( "button_disabled" ) ) {
                                  this.indexRequestedEvent.fire();
                              }
                          } );

        if( p_buttons.fullscreen && this.fullscreen.isAvailable() ) {
            this.$buttonsFullscreen.attr( { role: "button", tabindex: "0", title: "Fullscreen" } )
                                   .on( "click", () => this.fullscreen.toggle() )
                                   .removeClass( "display_optional" );
        }
        else {
            this.$buttonsFullscreen.closest( "li" ).remove();
        }

        // Enter or Space on a focused button acts as a click
        $( ".toolbar [role=button]" ).on( "keydown", ( event ) => {
            if( event.key === "Enter" || event.key === " " ) {
                event.preventDefault();
                $( event.currentTarget ).trigger( "click" );
            }
        } );
    }

    // The index button is useless on the index screen
    enableIndexButton( p_enabled )
    {
        this.$buttonsIndex.toggleClass( "button_disabled", !p_enabled )
                          .attr( "aria-disabled", p_enabled ? null : "true" );
    }
}
