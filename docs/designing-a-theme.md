# Designing a theme

In order to ease the personalization of galleries’ appearance, EZWebGallery let you design your own **skins**. They are saved in *.skin* file format which you can open latter to apply them to other galleries. **Skins don’t change the behavior of a gallery**: only its appearance.

Important information:

1. Regenerating a gallery with a new skin or after a skin modification is blazing fast. Don’t hesitate to often click on the *Generate* button in order to evaluate the result.
2. The skin *Exemple_Highlight.skin* was crafted to help understanding the meaning of the various parameters. Using flashy colors, you can easily visualize their influence.

Just as the gallery is composed of the two *Index* and *Photo* screens, the *Skin Designer* windows is composed of tabs:

- **Thumbnails**, to set the parameters concerning the *Index screen* and its thumbnails,
- **Photo**, is about the *Photo screen*,
- **Loader**, the loading screen of the former galleries. It is not used anymore.

**Skin name:** the field set the name of the currently opened skin. It will appear in the *Appearance tab*.

## Thumbnails

- **Background**: Can be a wallpaper image or a color.
- **Gallery Title**: Font, size, color and alignment of the title, displayed above the thumbnails.
- **Thumbnails Mosaic**: To configure the appearance of the area holding the thumbnails. Man can set a background (image or fill color) and a **Border** (Width and color). **Space between thumbs** is the gap between the thumbnails. On a wide screen, the mosaic is displayed as a card on the background.
- **Thumbnails**: Settings to configure the aesthetics of the thumbnails themselves. The border framing the thumbnails can have a different color when hovering the mouse. **Note** that the size of the thumbnails is not part of a skin. It is set in the *Appearance tab* of the main window.

![Configuring the index skin.](images/Skin_Navigation_Orient.png)
*Configuring the index skin.*

![Index Screen](images/Index_Istanbul.jpg)

## Photo

- **Screen**: the background of the Photo Screen. Can be an image (texture) or a plain color.
- **Navigation**: Images used for the “previous” and “next” buttons, displayed on the sides of the screen. On touch screens, they give way to swiping.
- **Framing**: Concerns the frame around the photo: width, color (a plain color or a texture), and its “*padding*” which is the space between the photo and the frame.
- **Caption**: Font, size, weight and color of the photo’s caption, displayed at the bottom of the screen. Its background is the color of the frame.

![SkinTab_Photo](images/SkinTab_Photo.png)
*Configuring the “Photo screen”. Skin Orient.*

![Photo Screen Istanbul](images/Photo_Istanbul1.jpg)
