// Writes a small PNG then reads it back: needs the PNG coder, so it checks that the coders load.
#include <Magick++.h>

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
    try {
        Magick::Image image(Magick::Geometry(8, 8), Magick::Color("red"));
        image.write(argv[1]);

        Magick::Image reread;
        reread.read(argv[1]);
        if (reread.columns() != 8 || reread.rows() != 8) {
            std::cerr << "unexpected size" << std::endl;
            return EXIT_FAILURE;
        }
        std::cout << "Quantum depth: " << MAGICKCORE_QUANTUM_DEPTH << std::endl;
    }
    catch (const Magick::Exception& e) {
        std::cerr << e.what() << std::endl;
        return EXIT_FAILURE;
    }
    return EXIT_SUCCESS;
}
