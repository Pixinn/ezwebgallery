cmake_minimum_required(VERSION 3.15)
project(test_package CXX)

find_package(ImageMagick6 REQUIRED CONFIG)

add_executable(test_package test_package.cpp)
target_link_libraries(test_package PRIVATE ImageMagick6::Magick++)
target_compile_features(test_package PRIVATE cxx_std_11)
