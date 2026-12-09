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

// The photos loaded, decoded and ready to be displayed: at most p_capacity of them.
// When full, the least recently used one is dropped and its memory freed. The pinned photos,
// those on the carousel's slides, are never dropped.
// An entry is the best file loaded for a photo: { id, set, url, width, image }
class CImageCache
{
    constructor( p_capacity )
    {
        this.capacity = Math.max( 3, p_capacity );
        this.entries = new Map();   // id -> entry, from the least to the most recently used
        this.pinned = new Set();
    }

    get size()
    {
        return this.entries.size;
    }

    // The entry of a photo, or undefined. It becomes the most recently used.
    get( p_id )
    {
        const entry = this.entries.get( p_id );
        if( entry ) {
            this.entries.delete( p_id );
            this.entries.set( p_id, entry );
        }
        return entry;
    }

    // Without changing the order
    peek( p_id )
    {
        return this.entries.get( p_id );
    }

    put( p_entry )
    {
        const previous = this.entries.get( p_entry.id );
        if( previous && previous.image !== p_entry.image ) {
            CImageCache.free( previous );
        }
        this.entries.delete( p_entry.id );
        this.entries.set( p_entry.id, p_entry );
        this.evict();
    }

    pin( p_ids )
    {
        this.pinned = new Set( p_ids );
        this.evict();
    }

    evict()
    {
        for( const [ id, entry ] of this.entries ) {
            if( this.entries.size <= this.capacity ) {
                break;
            }
            if( !this.pinned.has( id ) ) {
                this.entries.delete( id );
                CImageCache.free( entry );
            }
        }
    }

    // Without any reference left, the browser frees the decoded image
    static free( p_entry )
    {
        p_entry.image.removeAttribute( "src" );
        p_entry.image = null;
    }
}
