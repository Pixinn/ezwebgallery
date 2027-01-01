/* 
 *  EZWebGallery:
 *  Copyright (C) 2011 Christophe Meneboeuf <christophe@xtof.info>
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


#include <cstdlib>
#include <string>
#ifdef _WIN32
    #define WIN32_LEAN_AND_MEAN
    #define NOMINMAX
    #include <windows.h>
#endif

#include <QtGlobal>
#include <QCoreApplication>
#include <QDesktopServices>
#include <QLocale>
#include <QDir>
#include <QImageReader>
#include <QTextStream>
#include <QString>

#include "CPlatform.h"
#include "builddate.h"
#include "buildcommit.h"

/*************************** VARIABLES STATIQUES ****************/
const QRegularExpression CPlatform::m_forbiddenCharacters = QRegularExpression("[ '<>.%/\\*|\"()&:?]"); //Les caractères interdits du filesystem
const QStringList CPlatform::m_languageList = QStringList() << QObject::tr("English")   // !! Entrer ici toutes les langues suportées !!! //
                                                            << QObject::tr("French");   // !! L'ordre ne pas changer d'une version à une autre !! //
QString CPlatform::m_language = QString();

/*************************** METHODES *********************/
CPlatform::CPlatform()
{

}

/**************************
* revision()
* ----------
* Retourne le numéro de révision.
***************************/
QString CPlatform::revision()
{
    QString buildDate( BUILD_DATE );
    buildDate.replace('-','/');
    buildDate = buildDate.left( buildDate.indexOf(" ") );

    return buildDate;
}



/**************************
* commit()
* ----------
* Returns the first 8 characters of the git commit the application was built from.
* Empty if it was unknown at build time.
***************************/
QString CPlatform::commit()
{
    return QString( BUILD_COMMIT );
}



/**************************
* revisionInt()
* ----------
* Retourne le numéro de révision.
***************************/
unsigned int CPlatform::revisionInt()
{
    QString buildDate( BUILD_DATE );
    buildDate.remove('-');
    buildDate = buildDate.left( buildDate.indexOf(" ") );

    return buildDate.toInt();
}


/**************************
* language()
* ----------
* Retourne la langue de l'ui si elle a été configurée
* sinon retourne la langue de l'os
***************************/
QString CPlatform::language( )
{
    if( m_language.isEmpty( ) ){
	    return QLocale::system().name().section('_', 0, 0);
    }
    else{
        return m_language;
    }
}



/**************************
* setLanguage( const QString &language  )
* ----------
* Indique la langue utilisée
***************************/
void CPlatform::setLanguage( const QString &language )
{
    m_language = language;
}


/**************************
* languageList()
* ----------
* Retourn la liste des langues supportées
***************************/
QStringList CPlatform::languageList( )
{
    return m_languageList;
}


/**************************
* defaultFont()
* ----------
* Retourne la police par défaut du system
***************************/
QFont CPlatform::defaultFont()
{
    // macOS: shipped with every version since 10.6
#ifdef Q_OS_MACOS
    return QFont("Helvetica Neue",11);
#endif
    //Linux
#ifdef Q_OS_LINUX
    return QFont("Nimbus Sans L",8);
#endif
    //Windows (par défaut)
    return QFont("MS Shell Dlg 2",8);
}

/**************************
* applicationDirPath()
* ----------
* Retourne le répertoire où se trouve le programme
***************************/
QString CPlatform::applicationDirPath()
{
    // macOS: the executable's directory, EZWebGallery.app/Contents/MacOS
    return QCoreApplication::applicationDirPath();
}


#ifdef Q_OS_MACOS
/**************************
* bundleResourcesPath()
* ----------
* macOS: the Resources directory of the application bundle (EZWebGallery.app/Contents/Resources),
* where the build stages "data" and "skins"
***************************/
QString CPlatform::bundleResourcesPath()
{
    return QDir( applicationDirPath() + QString("/../Resources") ).absolutePath();
}
#endif


#if !defined(Q_OS_WIN32) && !defined(Q_OS_MACOS)
/**************************
* sharedDirPath()
* ----------
* Linux: the directory holding "data" and "skins". The executable's own when the build staged them
* there (build tree), otherwise the one they are installed in.
***************************/
static QString sharedDirPath()
{
    const QDir exeDir( QCoreApplication::applicationDirPath() );
    if( exeDir.exists( "data/index.html" ) && exeDir.exists( "skins/default.skin" ) ) {
        return exeDir.absolutePath();
    }
    return QString("/usr/share/ezwebgallery");
}
#endif


/**************************
* skinDirPath()
* ----------
* Retourne le répertoire où se trouvent les skins fournies
***************************/
QString CPlatform::skinDirPath()
{
#if defined(Q_OS_WIN32)
    return applicationDirPath() + QString("/skins");
#elif defined(Q_OS_MACOS)
    return bundleResourcesPath() + QString("/skins");
#else
    return sharedDirPath() + QString("/skins");
#endif
}


/**************************
* resourceDirPath()
* ----------
* Retourne le répertoire contenant les resources
***************************/
QString CPlatform::resourceDirPath( void )
{
#if defined(Q_OS_WIN32)
    return applicationDirPath() + QString("/data");
#elif defined(Q_OS_MACOS)
    return bundleResourcesPath() + QString("/data");
#else
    return sharedDirPath() + QString("/data");
#endif
}


/**************************
* forbiddenCharacters()
* ----------
* Retourne les caractères interdits.
* ex: pour nommer un nom de fichier
***************************/
QRegularExpression CPlatform::forbiddenCharacters()
{
    return m_forbiddenCharacters;
}


/***************************** OUTILS *******************************/

#include "CError.h"

//Outils suceptibles d'être utilisés par plusieurs classes

/*************************
* getImagesInDir( const QDir &dir, QString filter = "All" )
*----------------------
* Retourne la liste des images du répertoire "dir"
* Si filter = "All", tous les formats d'images supportés seront pris en compte
**************************/
QStringList CPlatform::getImagesInDir( const QDir &dir, QStringList filter )
{
    QStringList imagesFilter;
    QStringList photoList;

	//Construction de la liste de tous les formats supportés si aucun filtre n'a été spécifié
	if( filter.isEmpty() )
    {
            QByteArray supportedImageFormat;
            QList<QByteArray> supportedImageFormats = QImageReader::supportedImageFormats( );
            foreach( supportedImageFormat, supportedImageFormats){
                    imagesFilter << QString("*.") + supportedImageFormat;
            }
    }
    //Utilisation du filtre fourni en entrée
    else{
            imagesFilter = filter;
    }
            photoList = dir.entryList( imagesFilter, QDir::Readable | QDir::Files, QDir::Name ); //Récupération de la liste

	return photoList;
}



/*************************
* copyDirectory( QDir source, QDir destination, QString &errorMsg )
*----------------------
* Copie récursive du contenu du répertoire source dans le répertoire destination
* Renvoie true si succès ou false sinon
* In: QDir source - répertoire source
* In: QDir destination - répertoire destination
* Out: QString &errorMsg - message d'erreur si pb
* Return: true si succès, false si échec
**************************/
//Inspiré par niak74 : http://www.siteduzero.com/forum-83-434816-p1-qt---supprimer-un-dossier.html
CError CPlatform::copyDirectory( QDir source, QDir destination )
{
    CError err;
    source.setFilter(QDir::NoDotAndDotDot | QDir::AllEntries);

    foreach(QFileInfo fileInfo, source.entryInfoList())
    {
        if(fileInfo.isDir())
        {
            QDir currentDestPath = destination;
            QFileInfo destDirInfo( destination.absoluteFilePath(fileInfo.fileName()) );
            if( !destDirInfo.exists() ){ //Si le répertoire n'existe pas déjà, on le créé
                if ( !destination.mkdir( fileInfo.fileName() ) ){ //Erreur lors de la création du rep
                    return CError( CError::DirectoryCreation, destination.absolutePath() + "/" + fileInfo.fileName() );
                }
            }
            currentDestPath.cd( fileInfo.fileName() ); //On entre dans le répertoire
            err = copyDirectory(fileInfo.filePath(), currentDestPath); //On le clone => récursivité !
            if( !err.isEmpty() ) {
                return err;
            }
            //if( !copyDirectory(fileInfo.filePath(), currentDestPath, errorMsg) ){ 
            //    return false;
            //}
        }
        else{
            // Si le fichier existe déjà : le supprimer
            QFileInfo destFileInfo( destination.absoluteFilePath(fileInfo.fileName()) );
            if( destFileInfo.exists() ){
                if( !destination.remove( destFileInfo.fileName() ) ){//Impossible de supprimer le fichier
                    return CError(CError::FileCreation, source.absoluteFilePath(fileInfo.fileName()) );
                }
            }
            if(!QFile::copy( fileInfo.absoluteFilePath(), destination.absoluteFilePath(fileInfo.fileName()) ) ){
                return CError( CError::FileCreation ,source.absoluteFilePath(fileInfo.fileName()) );
            }

        }

    }

    return err; //Empty error
}

/*************************
* readTranslatedTextFile( QString baseName )
*----------------------
* Charge la bonne version (bonne langue) d'un fichier texte des ressources
* en fonction de la langue actuelle de l'ui.
* In: (QString) nom de base du fichier AVEC EXTENSION, sans le suffixe de langue
* Return: (QString) Texte chargé
**************************/
QString CPlatform::readTranslatedTextFile( const QString &baseName )
{
    QString langSuffix;
    QString trFileName;
    QString enFileName; //on calcule le nom du fichier anglais pour se rabattre dessus par défaut
    QString enSuffix( "_en" );
    int indexOf;
    
    //Détermination du suffixe en fonction de la langue
    if( m_language == "fr" ){
        langSuffix = QString("_fr" );
    }
    else{ //Par défaut : anglais
        langSuffix = enSuffix;
    }
    //Composition du nom
    trFileName = QString( ":/text/" ) + baseName;
    enFileName = trFileName;
    indexOf = trFileName.lastIndexOf( QChar('.') );
    if( indexOf != -1 ){
        enFileName = enFileName.insert( indexOf, enSuffix );
        trFileName = trFileName.insert( indexOf, langSuffix );
    }
    else{
        enFileName = enFileName.append( enSuffix );
        trFileName = trFileName.append( langSuffix );
    }

    QFile* fileToRead = new QFile( trFileName );
    if( !fileToRead->exists() ){ //Si le fichier traduit n'éxiste pas on se rabat sur l'Anglais
        delete fileToRead;
        fileToRead = new QFile( enFileName );
    }
    if( !fileToRead->open(QIODevice::ReadOnly | QIODevice::Text) ) {
        delete fileToRead;
        return QString();
    }
    QTextStream textStream( fileToRead );
    textStream.setEncoding(QStringConverter::Utf8);
    QString returnedValue = textStream.readAll();
    delete fileToRead;
    return returnedValue;
}

/*************************
* limitOpenMPThreads( )
*----------------------
* Disable OpenMP by limiting it to one thread
**************************/
void CPlatform::limitOpenMPThreads(void)
{
#ifdef Q_OS_WIN32
    _putenv_s( "MAGICK_THREAD_LIMIT", "1" );
#else
    setenv("MAGICK_THREAD_LIMIT", "1", 1);
#endif
}


/*************************
* setImageMagickPaths( )
*----------------------
* Windows: the prebuilt ImageMagick looks for its coders, filters and configuration files with
* registry keys that its installer writes. They are deployed next to the executable instead: tell
* ImageMagick so, unless already set. To call before InitializeMagick().
**************************/
void CPlatform::setImageMagickPaths(void)
{
#ifdef Q_OS_WIN32
    wchar_t exePath[ 32768 ];   //Longest path Windows supports
    DWORD length = GetModuleFileNameW( nullptr, exePath, sizeof(exePath) / sizeof(exePath[0]) );
    if( length == 0 || length >= sizeof(exePath) / sizeof(exePath[0]) ) {
        return;
    }
    std::wstring exeDir( exePath, length );
    exeDir = exeDir.substr( 0, exeDir.find_last_of( L"\\/" ) );
    for( const wchar_t* variable : { L"MAGICK_CODER_MODULE_PATH", L"MAGICK_CODER_FILTER_PATH", L"MAGICK_CONFIGURE_PATH" } ) {
        if( _wgetenv( variable ) == nullptr ) {
            _wputenv_s( variable, exeDir.c_str() );
        }
    }
#endif
}
