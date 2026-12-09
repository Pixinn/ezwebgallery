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

// The url follows the viewer: #PhotoN while photo N is displayed, nothing on the index.
// Opening the viewer adds an entry to the history: the Back button, or Android's, closes it.
// The links to #PhotoN, of the former galleries too, open the photo.
class CUrl
{
    constructor( p_nbPhotos )
    {
        this.nbPhotos = p_nbPhotos;
        this.pushed = false;    // The viewer's entry is in the history, after the index's
        this.foreign = false;   // The viewer's entry was not created by it: a #PhotoN typed in the address bar
        this.photoRequestedEvent = new CEvent();   // Back or Forward to a photo: its id
        this.indexRequestedEvent = new CEvent();   // Back to the index

        window.addEventListener( "popstate", ( event ) => {
            const own = event.state && event.state.photo;
            const id = own || this.idFromHash();
            if( id !== null ) {
                // Only the viewer's own entries are known to follow the index's
                this.pushed = !!own;
                this.foreign = !own;
                this.photoRequestedEvent.fire( id );
            }
            else {
                this.pushed = false;
                this.foreign = false;
                this.indexRequestedEvent.fire();
            }
        } );
    }

    // The photo of the url, or null
    idFromHash()
    {
        const match = /^#Photo(\d+)$/i.exec( window.location.hash );
        if( match ) {
            const id = parseInt( match[ 1 ], 10 );
            if( id >= 1 && id <= this.nbPhotos ) {
                return id;
            }
        }
        return null;
    }

    indexUrl()
    {
        return window.location.pathname + window.location.search;
    }

    // At startup, on a link to a photo: the index comes first in the history, so that Back leads to it
    replaceWithIndex()
    {
        history.replaceState( null, "", this.indexUrl() );
    }

    onOpened( p_id )
    {
        if( this.pushed || this.foreign ) {
            this.onChanged( p_id );
        }
        else {
            history.pushState( { photo: p_id }, "", "#Photo" + p_id );
            this.pushed = true;
        }
    }

    onChanged( p_id )
    {
        history.replaceState( { photo: p_id }, "", "#Photo" + p_id );
    }

    // Closing the viewer. Returns true if done by going back in the history: indexRequestedEvent follows.
    close()
    {
        if( this.pushed ) {
            this.pushed = false;
            history.back();
            return true;
        }
        this.foreign = false;
        history.replaceState( null, "", this.indexUrl() );
        return false;
    }
}
