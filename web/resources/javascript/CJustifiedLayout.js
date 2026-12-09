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

// Lays the thumbnails out in rows filling the whole width, each thumbnail keeping its photo's aspect ratio.
// Pure computation, without any DOM access.
//
// p_ratios:     width / height of each photo
// p_width:      width available, in CSS pixels
// p_rowHeight:  targeted height of a row's images, in CSS pixels
// p_decoration: width, and height, each tile adds around its image (its borders)
//
// Returns { height, rows: [ { top, height, imageHeight, first, last, tiles: [ { index, left, width } ] } ] }
// A row's height and the tiles' widths include the decoration.
class CJustifiedLayout
{
    static compute( p_ratios, p_width, p_rowHeight, p_decoration )
    {
        const rows = [];
        let top = 0;
        let first = 0;

        while( first < p_ratios.length )
        {
            // Adds tiles until the row is wide enough. Then keeps the last tile only if the row's height
            // is closer to the target with it than without it.
            let ratios = 0;
            let last = first;
            let height = CJustifiedLayout.imageHeight( p_ratios[ first ], 1, p_width, p_decoration );
            let full = false;
            while( last < p_ratios.length )
            {
                const withTile = CJustifiedLayout.imageHeight( ratios + p_ratios[ last ], last - first + 1, p_width, p_decoration );
                if( withTile <= p_rowHeight ) {
                    full = true;
                    // The row overflows without being scaled: keeping the tile, or not?
                    if( last > first && ( p_rowHeight - withTile ) > ( height - p_rowHeight ) ) {
                        last--;
                    }
                    else {
                        height = withTile;
                        ratios += p_ratios[ last ];
                    }
                    break;
                }
                ratios += p_ratios[ last ];
                height = withTile;
                last++;
            }
            if( !full ) {
                // The last row is not stretched to the full width
                last = p_ratios.length - 1;
                height = p_rowHeight;
            }
            else {
                last = Math.min( last, p_ratios.length - 1 );
            }

            const row = CJustifiedLayout.buildRow( p_ratios, first, last, top, height, p_width, p_decoration, full );
            rows.push( row );
            top += row.height;
            first = last + 1;
        }

        return { height: top, rows: rows };
    }

    // Height of the images of a row whose tiles fill the width exactly
    static imageHeight( p_sumRatios, p_nbTiles, p_width, p_decoration )
    {
        return Math.max( 1, ( p_width - p_nbTiles * p_decoration ) / p_sumRatios );
    }

    static buildRow( p_ratios, p_first, p_last, p_top, p_imageHeight, p_width, p_decoration, p_full )
    {
        const tiles = [];
        let left = 0;
        for( let i = p_first; i <= p_last; i++ ) {
            // Rounded positions: the tiles' borders are crisp and they touch each other
            const right = ( p_full && i === p_last ) ? p_width
                                                     : Math.round( left + p_ratios[ i ] * p_imageHeight + p_decoration );
            tiles.push( { index: i, left: left, width: right - left } );
            left = right;
        }
        const imageHeight = Math.round( p_imageHeight );
        return {
            top: p_top,
            height: imageHeight + p_decoration,
            imageHeight: imageHeight,
            first: p_first,
            last: p_last,
            tiles: tiles
        };
    }
}
