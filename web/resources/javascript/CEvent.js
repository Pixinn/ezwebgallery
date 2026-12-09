/*
 *  EZWebGallery:
 *  Copyright (C) 2013 Christophe Meneboeuf <xtof@ezwebgallery.org>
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

// A minimal observer: the modules talk to each other through events, not direct calls.
// Each subscriber is called with the payload given to fire().
class CEvent
{
    constructor()
    {
        this.subscribers = [];
    }

    subscribe( subscriber )
    {
        if( typeof subscriber === "function" && !this.subscribers.includes( subscriber ) ) {
            this.subscribers.push( subscriber );
        }
    }

    unsubscribe( subscriber )
    {
        const index = this.subscribers.indexOf( subscriber );
        if( index !== -1 ) {
            this.subscribers.splice( index, 1 );
        }
    }

    fire( payload )
    {
        // A copy: a subscriber may unsubscribe while being called
        for( const subscriber of this.subscribers.slice() ) {
            subscriber( payload );
        }
    }
}
