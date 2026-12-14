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

#include <QAction>
#include <QDesktopServices>
#include <QIcon>
#include <QScreen>
#include <QStyle>
#include <QToolBar>
#include <QWebEngineHistory>
#include <QWebEngineView>

#include "WinHelp.h"
#include "CPlatform.h"


// The help is in English, and in French in the folder fr
QUrl WinHelp::homeUrl()
{
    if( CPlatform::language() == QLatin1String( "fr" ) ) {
        return QUrl( QStringLiteral( "qrc:/help/fr/index.html" ) );
    }
    return QUrl( QStringLiteral( "qrc:/help/index.html" ) );
}


/*************************
* acceptNavigationRequest( )
*----------------------
* The help's pages are displayed here; the websites, in the system's browser
**************************/
bool CHelpPage::acceptNavigationRequest( const QUrl& url, NavigationType type, bool isMainFrame )
{
    if( url.scheme() == QLatin1String( "qrc" ) || url.scheme() == QLatin1String( "about" ) ) {
        return QWebEnginePage::acceptNavigationRequest( url, type, isMainFrame );
    }
    QDesktopServices::openUrl( url );
    return false;
}


/*************************
* Constructor
**************************/
WinHelp::WinHelp( QWidget* parent )
    : QMainWindow( parent )
{
    setWindowTitle( tr( "EZWebGallery manual" ) );
    // Wide enough for the pages and their screen captures, tall enough to read; within the screen
    QSize size( 1040, 1000 );
    if( parent != nullptr && parent->screen() != nullptr ) {
        size = size.boundedTo( parent->screen()->availableGeometry().size() * 0.9 );
    }
    resize( size );

    m_view = new QWebEngineView( this );
    m_view->setPage( new CHelpPage( m_view ) );
    m_view->setContextMenuPolicy( Qt::NoContextMenu );
    setCentralWidget( m_view );

    // Back, forward and the contents
    QToolBar* toolbar = addToolBar( tr( "Navigation" ) );
    toolbar->setMovable( false );
    QAction* back = toolbar->addAction( style()->standardIcon( QStyle::SP_ArrowBack ), tr( "Back" ) );
    QAction* forward = toolbar->addAction( style()->standardIcon( QStyle::SP_ArrowForward ), tr( "Forward" ) );
    QAction* home = toolbar->addAction( QIcon( QStringLiteral( ":/icons/images/help-contents-5.png" ) ), tr( "Contents" ) );
    back->setShortcut( QKeySequence::Back );
    forward->setShortcut( QKeySequence::Forward );
    connect( back, &QAction::triggered, m_view, &QWebEngineView::back );
    connect( forward, &QAction::triggered, m_view, &QWebEngineView::forward );
    connect( home, &QAction::triggered, this, [this]() { m_view->load( homeUrl() ); } );
    // The history is up to date once the page is loaded, not yet when its address changes
    auto updateButtons = [this, back, forward]() {
        back->setEnabled( m_view->history()->canGoBack() );
        forward->setEnabled( m_view->history()->canGoForward() );
    };
    connect( m_view, &QWebEngineView::urlChanged, this, updateButtons );
    connect( m_view, &QWebEngineView::loadFinished, this, updateButtons );
    back->setEnabled( false );
    forward->setEnabled( false );

    m_view->load( homeUrl() );
}


/*************************
* showHelp( )
*----------------------
* Displays the window, in front of the others
**************************/
void WinHelp::showHelp( )
{
    show();
    raise();
    activateWindow();
}
