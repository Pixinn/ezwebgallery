/*
 *  EZWebGallery:
 *  Copyright (C) 2027 Christophe Meneboeuf <christophe@xtof.info>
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

#ifndef MACAPPMENU_H
#define MACAPPMENU_H

class QAction;

namespace MacAppMenu
{
    /* macOS: keeps "action" with the other "About" entries, at the top of the application menu.
       Its role must be ApplicationSpecificRole: Qt always inserts these entries after "Preferences". */
    void keepWithAbout( const QAction* action );
}

#endif // MACAPPMENU_H
