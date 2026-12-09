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

#include "behaviors/CBehaviorAnalytics.hpp"
#include "CGalleryGeneratorFeeder.h"
#include "CDirChecker.h"



//Heights of the thumbnail sets, in pixels. The index lays the thumbnails out in rows of a
//common height: the browser picks the smallest set at least as high as a row, in device pixels.
const int CGalleryGeneratorFeeder::s_thumbHeights[ s_nbThumbHeights ] = {
    120, 180, 240, 320, 420, 560, 720
};


/**************************************
* CGalleryGeneratorFeeder( ...  )
*
* The constructor will modify / add field in order to please the CGalleryGenerator
*
***************************************/
// 
CGalleryGeneratorFeeder::CGalleryGeneratorFeeder(  const CProjectParameters & p_ProjectParams,
                          const CSkinParameters & p_SkinParams,
                          const QList<CPhotoProperties*> & p_PhotoProperties) :
    m_ProjectParams( p_ProjectParams ), m_SkinParams( p_SkinParams )
{
    //Copy the properties - they will be used in another thread
     m_PhotoProperties.clear();
     foreach( CPhotoProperties* properties, p_PhotoProperties )    {
        m_PhotoProperties << *properties;
     }

    //Gallery Configuration
    m_ProjectParams.m_galleryConfig.description.replace("\n"," ");
    m_ProjectParams.m_galleryConfig.url.remove(' ');

    //Computes
    computePhotoSizes();
    computeThumbSizes();
    optionnalBehaviors();
}


/**************************************
* checkImages(  )
*
* Returns true if the photos and the thumbnails to be generated
* are present in the proper dirs
***************************************/
bool CGalleryGeneratorFeeder::isOutFolderUpToDate( void ) const
{
    QStringList photosNames;
    foreach( CPhotoProperties prop, m_PhotoProperties ) {
        photosNames << prop.encodedFilename();
    }
    //Every set to be generated, the HiDPI one included
    const QStringList photoSubDirs = m_PhotoSizes.keys();
    const QStringList thumbSubDirs = m_ThumbSizes.keys();
    QDir photosDir( m_ProjectParams.m_galleryConfig.outputDir );
    CDirChecker photoCheck( photosDir.absoluteFilePath( PHOTOSPATH ) );
    QDir thumbsDir( m_ProjectParams.m_galleryConfig.outputDir );
    CDirChecker thumbsCheck( thumbsDir.absoluteFilePath( THUMBSPATH ) );

    return ( photoCheck.areFilesInSubdir( photosNames, photoSubDirs ) &&  thumbsCheck.areFilesInSubdir( photosNames, thumbSubDirs ) );
}


/**************************************
* computePhotoSizes(  )
*
* Computes the size of the photos to be generated
* Returns: Computed sizes. Key: folder to save.
***************************************/
void CGalleryGeneratorFeeder::computePhotoSizes( void )
{
    int n = 1; //folder appendix
   
    //HiDPI ??
    const int hiDpiSize = 2560; //Nexus 10
    if( m_ProjectParams.m_photosConfig.f_hiDpi == true ) {
        m_PhotoSizes.insert( QString(RESOLUTIONPATH) + QString::number(n++),
                  QSize( hiDpiSize, hiDpiSize ) );
    }

    //max size
    m_PhotoSizes.insert( QString(RESOLUTIONPATH) + QString::number(n++),
                  QSize( m_ProjectParams.m_photosConfig.maxSizeW, m_ProjectParams.m_photosConfig.maxSizeH ) );
    //intermediate sizes
    if( m_ProjectParams.m_photosConfig.nbIntermediateResolutions > 2)
    {
        int spaceW;
        int spaceH;
        int nbRes = m_ProjectParams.m_photosConfig.nbIntermediateResolutions - 2;
        spaceW = (m_ProjectParams.m_photosConfig.maxSizeW - m_ProjectParams.m_photosConfig.minSizeW)/(nbRes+1);
        spaceH = (m_ProjectParams.m_photosConfig.maxSizeH - m_ProjectParams.m_photosConfig.minSizeH)/(nbRes+1);
        for(int i = 1; i <= nbRes; i++){
            m_PhotoSizes.insert( QString(RESOLUTIONPATH) + QString::number(n++),
                          QSize( m_ProjectParams.m_photosConfig.maxSizeW - i*spaceW, m_ProjectParams.m_photosConfig.maxSizeH - i*spaceH ) );
        }
    }
    //min size
    m_PhotoSizes.insert( QString(RESOLUTIONPATH) + QString::number(n++),
                  QSize( m_ProjectParams.m_photosConfig.minSizeW, m_ProjectParams.m_photosConfig.minSizeH ) );
}


/**************************************
* computeThumbSizes(  )
*
* Computes the size of the thumbnails to be generated
* Returns: Computed sizes. Key: folder to save.
***************************************/
void CGalleryGeneratorFeeder::computeThumbSizes( void )
{
    //A set is a bounding box: as high as the set's height, and wide enough for all but panoramas.
    //Its folder is named after its height ("h240"): the square thumbnails of the former galleries,
    //in "res1" to "res8", are not taken for up to date.
    for( int i = 0; i < s_nbThumbHeights; i++ ) {
        const int height = s_thumbHeights[i];
        m_ThumbSizes.insert( thumbSetName( height ), QSize( s_thumbMaxRatio * height, height ) );
    }
}


/**************************************
* thumbSetName( int )
*
* The name of a thumbnail set: its folder, and its key in parameters.json
***************************************/
QString CGalleryGeneratorFeeder::thumbSetName( int height )
{
    return QString( "h%1" ).arg( height, 3, 10, QChar('0') ); //3 digits: the names sort as the heights
}



/**************************************
* optionnalBehaviors(  )
*
* Adds the optional behaviors of the gallery
***************************************/
void CGalleryGeneratorFeeder::optionnalBehaviors()
{
    // Google Analytics
    // Added anyway or the tag won't be cleared in HTML
    m_BehaviorsOptionnal.append(QSharedPointer<IBehavior>{new CBehaviorAnalytics{ m_ProjectParams.m_galleryConfig }});
}
