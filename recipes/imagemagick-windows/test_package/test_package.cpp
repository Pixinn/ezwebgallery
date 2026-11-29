// Writes a small PNG then reads it back: needs the PNG coder, so it checks that the coders load.
// Also checks the Magick++ 7 calls EZWebGallery relies on: alpha scaling and pixel export.
#include <Magick++.h>

#include <cmath>
#include <cstdlib>
#include <iostream>
#include <string>

int main(int argc, char** argv)
{
    if (argc < 2) {
        std::cerr << "usage: test_package OUTPUT.png" << std::endl;
        return EXIT_FAILURE;
    }
    Magick::InitializeMagick(*argv);
    std::cout << MagickCore::GetMagickVersion(nullptr) << std::endl;
    std::cout << "Quantum depth: " << MAGICKCORE_QUANTUM_DEPTH << ", HDRI: " << MAGICKCORE_HDRI_ENABLE << std::endl;
    try {
        Magick::Image image(Magick::Geometry(8, 8), Magick::Color("red"));
        image.write(argv[1]);

        Magick::Image reread;
        reread.read(argv[1]);
        if (reread.columns() != 8 || reread.rows() != 8) {
            std::cerr << "unexpected size" << std::endl;
            return EXIT_FAILURE;
        }

        // Half transparent, then exported as BGRA bytes and as RGB doubles
        reread.alpha(true);
        reread.evaluate(MagickCore::AlphaChannel, MagickCore::MultiplyEvaluateOperator, 0.5);
        unsigned char bgra[4];
        reread.write(0, 0, 1, 1, "BGRA", MagickCore::CharPixel, bgra);
        double rgb[3];
        reread.write(0, 0, 1, 1, "RGB", MagickCore::DoublePixel, rgb);
        std::cout << "BGRA: " << int(bgra[0]) << " " << int(bgra[1]) << " " << int(bgra[2]) << " " << int(bgra[3])
                  << ", RGB: " << rgb[0] << " " << rgb[1] << " " << rgb[2] << std::endl;
        if (bgra[2] != 255 || bgra[0] != 0 || std::abs(int(bgra[3]) - 128) > 1 || std::abs(rgb[0] - 1.0) > 1e-6) {
            std::cerr << "unexpected pixel values" << std::endl;
            return EXIT_FAILURE;
        }
    }
    catch (const Magick::Exception& e) {
        std::cerr << e.what() << std::endl;
        return EXIT_FAILURE;
    }
    return EXIT_SUCCESS;
}
