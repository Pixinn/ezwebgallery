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

#include "MacAppMenu.h"

#include <QAction>
#include <QPointer>

#import <AppKit/AppKit.h>

namespace
{
    // The "About" entries are the first group of the application menu: "action" goes just before its separator
    void moveToAbout( const QAction* action )
    {
        NSMenu* menu = [NSApp.mainMenu itemAtIndex:0].submenu;
        const NSInteger current = [menu indexOfItemWithTitle:action->text().toNSString()];
        NSInteger separator = 0;
        while( separator < menu.numberOfItems && ![menu itemAtIndex:separator].separatorItem ) {
            separator++;
        }
        if( current < 0 || current < separator || separator == menu.numberOfItems ) {
            return; // Not in the menu, or already in its place
        }
        NSMenuItem* item = [menu itemAtIndex:current];
        [menu removeItemAtIndex:current];
        [menu insertItem:item atIndex:separator];
    }
}

void MacAppMenu::keepWithAbout( const QAction* action )
{
    // Qt fills the menu again when a window is activated or the language changes. The entry is moved once
    // Qt is done: it sets the titles after inserting the entries.
    const QPointer<const QAction> guarded( action );
    __block bool pending = false;
    void (^update)(NSNotification*) = ^(NSNotification*) {
        if( pending ) {
            return;
        }
        pending = true;
        dispatch_async( dispatch_get_main_queue(), ^{
            pending = false;
            if( guarded && NSApp.mainMenu.numberOfItems > 0 ) {
                moveToAbout( guarded );
            }
        } );
    };
    for( NSNotificationName name in @[ NSMenuDidAddItemNotification, NSMenuDidChangeItemNotification ] ) {
        [NSNotificationCenter.defaultCenter addObserverForName:name object:nil queue:nil usingBlock:update];
    }
    update( nil );
}
