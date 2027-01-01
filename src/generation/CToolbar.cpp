/*
 *  EZWebGallery:
 *  Copyright (C) 2014 Christophe Meneboeuf <christophe@xtof.info>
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


#include <QString>
#include <QColor>
#include <QFile>
#include <QTextStream>
#include <QString>

#include "CCss.h"
#include "CToolbar.h"

CToolbarStyleFactory CToolbarStyleFactory::s_Instance;

IToolbarStyle::eStyle CToolbarStyleFactory::computeStyle( const QColor & color ) const
{
    qreal red = color.redF();
    qreal green = color.greenF();
    qreal blue = color.blueF();

    qreal luma = ( 0.299*red + 0.587*green + 0.114*blue ); //http://en.wikipedia.org/wiki/Luminosity
     
    if( luma > 0.5 ) { return IToolbarStyle::DARK; }
    else { return IToolbarStyle::LIGHT; }
}


const IToolbarStyle& CToolbarStyleFactory::getStyle( const QColor & color )
{
    if( computeStyle( color ) == IToolbarStyle::DARK ) {
        return m_dark;
    }
    else {
        return m_light;
    }
}

QString CToolbarStyleDark::getHtml( void ) const
{
    QString html;

    html += "<li><img src=\"resources/images/toolbar_icon_white_browse.svg\" class=\"button_browse\"></li>\n";
    html += "<li><img src=\"resources/images/toolbar_icon_white_fullscreen.svg\" class=\"button_screen display_optional\" ></li>\n";
    html += "<li><a href=\"https://github.com/Pixinn/ezwebgallery\"><img src=\"resources/images/toolbar_icon_browse_ezwebgallery.svg\" class=\"button_ezwebgallery\"></a></li>";

    return html;
}


CCssSelection CToolbarStyleDark::getCss( void ) const
{
    CCssSelection toolbar(".toolbar" );
    toolbar.setProperty( "background-color", "#111111" );
    return toolbar;
}


QString CToolbarStyleLight::getHtml( void ) const
{
    QString html;

    html += "<li><img src=\"resources/images/toolbar_icon_black_browse.svg\" class=\"button_browse\"></li>";
    html += "<li><img src=\"resources/images/toolbar_icon_black_fullscreen.svg\" class=\"button_screen display_optional\" ></li>\n";
    html += "<li><a href=\"https://github.com/Pixinn/ezwebgallery\"><img src=\"resources/images/toolbar_icon_browse_ezwebgallery.svg\" class=\"button_ezwebgallery\"></a></li>";

    return html;
}


CCssSelection CToolbarStyleLight::getCss( void ) const
{
    CCssSelection toolbar(".toolbar" );
    toolbar.setProperty( "background-color", "#EEEEEE" );
    return toolbar;
}



//////////////////////////////////////////////////


const QString CToolbarBehavior::FULLSCREEN_BUTTON("[FULLSCREEN_BUTTON]");


CToolbarBehavior::CToolbarBehavior(  const t_Buttons& buttons ) :
    m_buttons( buttons )
{
    QFile jsFile( ":/web/Toolbar.js" ); 
    if( !jsFile.open( QIODevice::Text|QIODevice::ReadOnly ) ) {
        return;
    }
    QTextStream jsTextStream( &jsFile );
    jsTextStream.setEncoding(QStringConverter::Utf8);
    m_toolbarJs = jsTextStream.readAll();
}


// Toolbar.js only declares which optional buttons are enabled: the gallery's script does the rest.
QString CToolbarBehavior::getJavascript( void ) const
{
    QString javascript( m_toolbarJs );
    javascript.replace( FULLSCREEN_BUTTON, m_buttons.fullscreen ? QString("true") : QString("false") );
    return javascript;
}
