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

#ifndef WINHELP_H
#define WINHELP_H

#include <QMainWindow>
#include <QUrl>
#include <QWebEnginePage>

class QAction;
class QToolBar;
class QWebEngineView;


// The help's pages, in the application's resources. The links to websites open in the system's browser.
class CHelpPage : public QWebEnginePage
{
    Q_OBJECT

public:
    explicit CHelpPage( QObject* parent = nullptr ) : QWebEnginePage( parent ) {}

protected:
    bool acceptNavigationRequest( const QUrl& url, NavigationType type, bool isMainFrame ) override;
};


// The help's window
class WinHelp : public QMainWindow
{
    Q_OBJECT

public:
    explicit WinHelp( QWidget* parent = nullptr );
    void showHelp( );                       //Displays the window, in front of the others

    static QUrl homeUrl();                  //The help's first page, in the language of the application
    static QUrl inLanguage( const QUrl& );  //The same help page, in the language of the application

protected:
    void changeEvent( QEvent* ) override;

private:
    void retranslate( );                    //The texts of the window, in the language of the application
    void followLanguage( );                 //Displays the page in the language of the application

    QWebEngineView* m_view;
    QToolBar* m_toolbar;
    QAction* m_back;
    QAction* m_forward;
    QAction* m_home;
};

#endif // WINHELP_H
