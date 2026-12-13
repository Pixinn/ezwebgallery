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

// Loads the photos into the cache (CImageCache): the displayed ones at once, the next ones in advance.
// A file is { id, set, url, width }: a photo at a given resolution (CPhotoStrategy).
// The prefetching follows the direction of the browsing; a few photos are also loaded in the other one.
// Each image is decoded once loaded: displaying it does not stutter.
class CPrefetcher
{
    static get PARALLEL() { return 2; }   // Prefetched files loading at the same time
    static get BEHIND()   { return 2; }   // Photos prefetched in the other direction

    // p_fileFor( id ): the file to load for a photo
    constructor( p_cache, p_nbPhotos, p_prefetchSize, p_fileFor )
    {
        this.cache = p_cache;
        this.nbPhotos = p_nbPhotos;
        this.prefetchSize = Math.max( 1, p_prefetchSize );
        this.fileFor = p_fileFor;
        this.loading = new Map();   // url -> { file, image, promise, prefetch }
        this.queue = [];            // Files waiting to be prefetched, the first one first
        this.waiting = new Map();   // url -> { file, promise, resolve, reject }: asked by loadSoon(), not started yet
    }

    // True if the cache has the photo in at least this file's resolution
    has( p_file )
    {
        const entry = this.cache.peek( p_file.id );
        return !!entry && entry.width >= p_file.width;
    }

    // Loads a file to display it: at once, before any prefetching. Resolved with the cache's entry.
    load( p_file )
    {
        const entry = this.cache.get( p_file.id );
        if( entry && entry.width >= p_file.width ) {
            return Promise.resolve( entry );
        }
        const loading = this.loading.get( p_file.url );
        if( loading ) {
            loading.prefetch = false;   // Not cancelled anymore by a new prefetching
            return loading.promise;
        }
        this.queue = this.queue.filter( ( file ) => file.url !== p_file.url );
        return this.start( p_file, false );
    }

    // Loads a file shown soon (a slide beside the displayed one): the first prefetching, after the displayed
    // photo. Resolved with the cache's entry, rejected if the user went elsewhere meanwhile.
    loadSoon( p_file )
    {
        const entry = this.cache.get( p_file.id );
        if( entry && entry.width >= p_file.width ) {
            return Promise.resolve( entry );
        }
        const loading = this.loading.get( p_file.url );
        if( loading ) {
            return loading.promise;
        }
        let waiting = this.waiting.get( p_file.url );
        if( !waiting ) {
            waiting = { file: p_file };
            waiting.promise = new Promise( ( resolve, reject ) => {
                waiting.resolve = resolve;
                waiting.reject = reject;
            } );
            waiting.promise.catch( () => {} );
            this.waiting.set( p_file.url, waiting );
        }
        this.queue = [ p_file, ...this.queue.filter( ( file ) => file.url !== p_file.url ) ];
        this.pump();
        return waiting.promise;
    }

    start( p_file, p_prefetch )
    {
        const image = new Image();
        image.decoding = "async";
        const loading = { file: p_file, image: image, prefetch: p_prefetch };
        loading.promise = new Promise( ( resolve, reject ) => {
            image.onload = () => {
                image.decode().catch( () => {} ).then( () => {
                    if( !this.loading.has( p_file.url ) ) {
                        return reject( new Error( "cancelled" ) );
                    }
                    this.loading.delete( p_file.url );
                    // A larger file of the same photo may have been loaded meanwhile
                    const current = this.cache.peek( p_file.id );
                    let entry = current;
                    if( !current || current.width < p_file.width ) {
                        entry = { id: p_file.id, set: p_file.set, url: p_file.url, width: p_file.width, image: image };
                        this.cache.put( entry );
                    }
                    resolve( entry );
                    this.pump();
                } );
            };
            image.onerror = () => {
                this.loading.delete( p_file.url );
                reject( new Error( "Cannot load " + p_file.url ) );
                this.pump();
            };
        } );
        loading.promise.catch( () => {} );   // A prefetching failing is not an error
        this.loading.set( p_file.url, loading );
        // A slide waiting for this file (loadSoon) gets it
        const waiting = this.waiting.get( p_file.url );
        if( waiting ) {
            this.waiting.delete( p_file.url );
            loading.promise.then( waiting.resolve, waiting.reject );
        }
        image.src = p_file.url;
        return loading.promise;
    }

    // The photo p_id is displayed, reached by moving in p_direction (1 or -1): what comes next is prefetched
    update( p_id, p_direction )
    {
        const direction = p_direction < 0 ? -1 : 1;
        const ids = [];
        for( let i = 1; i <= this.prefetchSize; i++ ) {
            ids.push( p_id + direction * i );
        }
        for( let i = 1; i <= CPrefetcher.BEHIND; i++ ) {
            ids.push( p_id - direction * i );
        }
        const wanted = ids.filter( ( id ) => id >= 1 && id <= this.nbPhotos );

        // The photos of the slides stay in the cache
        this.cache.pin( [ p_id - 1, p_id, p_id + 1 ] );

        // Prefetchings of photos not wanted anymore are cancelled: the user went elsewhere
        const wantedIds = new Set( [ p_id, ...wanted ] );
        for( const [ url, loading ] of this.loading ) {
            if( loading.prefetch && !wantedIds.has( loading.file.id ) ) {
                loading.image.removeAttribute( "src" );
                this.loading.delete( url );
            }
        }

        // The files asked by the slides come first, the others are given up
        const soon = [];
        for( const [ url, waiting ] of this.waiting ) {
            if( wantedIds.has( waiting.file.id ) ) {
                soon.push( waiting.file );
            }
            else {
                this.waiting.delete( url );
                waiting.reject( new Error( "cancelled" ) );
            }
        }
        const soonUrls = new Set( soon.map( ( file ) => file.url ) );
        this.queue = soon.concat( wanted.map( ( id ) => this.fileFor( id ) )
                                        .filter( ( file ) => !soonUrls.has( file.url ) ) )
                         .filter( ( file ) => !this.has( file ) && !this.loading.has( file.url ) );
        this.pump();
    }

    // Starts prefetching while there is room
    pump()
    {
        let prefetching = 0;
        for( const loading of this.loading.values() ) {
            if( loading.prefetch ) {
                prefetching++;
            }
        }
        // Not while a displayed photo is loading: it has the whole bandwidth
        const displaying = this.loading.size - prefetching;
        while( prefetching < CPrefetcher.PARALLEL && displaying === 0 && this.queue.length > 0 ) {
            const file = this.queue.shift();
            if( !this.has( file ) && !this.loading.has( file.url ) ) {
                this.start( file, true );
                prefetching++;
            }
        }
    }
}
