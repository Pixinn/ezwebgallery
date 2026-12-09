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

// A screen covers the whole window: the index or the photo viewer.
class CScreen
{
    constructor( $handle )
    {
        this.$handle = $handle;
        this.shownEvent = new CEvent();
        this.hiddenEvent = new CEvent();
    }

    isShown()
    {
        return !this.$handle.prop( "hidden" );
    }

    show()
    {
        if( !this.isShown() ) {
            this.$handle.prop( "hidden", false );
            this.shownEvent.fire( this );
        }
    }

    hide()
    {
        if( this.isShown() ) {
            this.$handle.prop( "hidden", true );
            this.hiddenEvent.fire( this );
        }
    }
}


// Only one screen is shown at a time.
class CScreenDeck
{
    constructor( screens )
    {
        this.screens = screens;
        this.current = null;
    }

    show( screen )
    {
        if( screen === this.current ) {
            return;
        }
        // The new screen is shown before the other is hidden: there is no blank frame in between.
        screen.show();
        for( const other of this.screens ) {
            if( other !== screen ) {
                other.hide();
            }
        }
        this.current = screen;
    }
}
