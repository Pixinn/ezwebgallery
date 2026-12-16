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

// Chooses which resolution of a photo to fetch, according to photos.technical.qualityStrategy:
// 0 - "Optimize screen usage": the smallest image at least as large as the available space
// 1 - "Optimize quality": the largest image fitting in the available space, never scaled up
class CPhotoStrategy
{
    static get SCREEN_USAGE() { return 0; }
    static get QUALITY()      { return 1; }

    constructor( p_properties )
    {
        this.properties = p_properties;
        this.strategy = p_properties.photos.technical.qualityStrategy;
        // In device pixels: the CSS size of the space times the pixel ratio
        this.space = { w: 0, h: 0 };
    }

    // p_space: the available space, in CSS pixels
    setSpace( p_space )
    {
        const dppx = window.devicePixelRatio || 1;
        this.space = { w: p_space.w * dppx, h: p_space.h * dppx };
    }

    // Returns { id, set, url, size: { w, h } }. p_id is 1-based.
    getImage( p_id )
    {
        const set = ( this.strategy === CPhotoStrategy.QUALITY ) ? this.getFittingSet( p_id )
                                                                 : this.getCoveringSet( p_id );
        return this.describe( p_id, set );
    }

    // The url and size of a given set of a photo
    describe( p_id, p_set )
    {
        const photo = this.properties.photos.list[ p_id - 1 ];
        const size = photo.sizes[ p_set ];
        return {
            id: p_id,
            set: p_set,
            url: Defines.IMAGES_PATH + "/" + p_set + "/" + photo.filename,
            size: { w: size.width, h: size.height }
        };
    }

    // The smallest set whose larger dimension covers the larger dimension of the space
    getCoveringSet( p_id )
    {
        const sizes = this.properties.photos.list[ p_id - 1 ].sizes;
        const spaceMax = Math.max( this.space.w, this.space.h );
        let best = this.properties.photos.technical.largetSet;  // sic: the name the generator writes
        let bestWidth = Number.MAX_VALUE;
        for( const [ set, size ] of Object.entries( sizes ) ) {
            if( Math.max( size.width, size.height ) >= spaceMax && size.width < bestWidth ) {
                best = set;
                bestWidth = size.width;
            }
        }
        return best;
    }

    // The largest set fitting entirely in the space
    getFittingSet( p_id )
    {
        const sizes = this.properties.photos.list[ p_id - 1 ].sizes;
        let best = this.properties.photos.technical.smallestSet;
        let bestWidth = 0;
        for( const [ set, size ] of Object.entries( sizes ) ) {
            if( size.width <= this.space.w && size.height <= this.space.h && size.width > bestWidth ) {
                best = set;
                bestWidth = size.width;
            }
        }
        return best;
    }
}
