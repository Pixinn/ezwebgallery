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

// The Fullscreen API, which replaces screenfull.
// Safari before 16.4 only has the webkit-prefixed version. iPhones have none: isAvailable() is then false.
class CFullscreen
{
    constructor()
    {
        this.changedEvent = new CEvent();
        const fire = () => this.changedEvent.fire( this.isActive() );
        document.addEventListener( "fullscreenchange", fire );
        document.addEventListener( "webkitfullscreenchange", fire );
    }

    isAvailable()
    {
        return !!( document.fullscreenEnabled || document.webkitFullscreenEnabled );
    }

    isActive()
    {
        return !!( document.fullscreenElement || document.webkitFullscreenElement );
    }

    toggle()
    {
        if( !this.isAvailable() ) {
            return;
        }
        const root = document.documentElement;
        let promise;
        if( this.isActive() ) {
            promise = document.exitFullscreen ? document.exitFullscreen() : document.webkitExitFullscreen();
        }
        else {
            promise = root.requestFullscreen ? root.requestFullscreen() : root.webkitRequestFullscreen();
        }
        // The request is refused when it does not come from a user gesture: nothing to do then.
        if( promise && promise.catch ) {
            promise.catch( ( error ) => TOOLS.trace( "Fullscreen: " + error ) );
        }
    }
}
