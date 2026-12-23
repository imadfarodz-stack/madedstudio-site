#!/bin/bash
# Compiles the arm's program for an Arduino Uno, for the virtual Uno and the Upload button.
#   tools/build-uno.sh files/ms_arm.ino files/uno/ms_arm.hex
# Needs avr-gcc (Ubuntu: apt install gcc-avr avr-libc) and two folders in $ARD (default /tmp/ard):
#   git clone --depth 1 -b 1.8.6 https://github.com/arduino/ArduinoCore-avr $ARD/core
#   git clone --depth 1 -b 1.2.2 https://github.com/arduino-libraries/Servo $ARD/servo
# In the Arduino IDE: Sketch, Export compiled binary gives the same kind of file.
set -e
D=${ARD:-/tmp/ard}; C=$D/core; O=$(mktemp -d); IN=$(realpath "$1"); OUT=$(realpath -m "$2")
F="-mmcu=atmega328p -DF_CPU=16000000L -DARDUINO=10819 -DARDUINO_AVR_UNO -DARDUINO_ARCH_AVR -Os -w -ffunction-sections -fdata-sections -flto -I$C/cores/arduino -I$C/variants/standard -I$D/servo/src -I$C/libraries/SoftwareSerial/src -I$C/libraries/EEPROM/src"
X="$F -std=gnu++11 -fpermissive -fno-exceptions -fno-threadsafe-statics -Wno-error=narrowing"
(echo '#include <Arduino.h>'; cat "$IN") > $O/s.cpp
avr-g++ $X -c $O/s.cpp -o $O/s.o
avr-g++ $X -c $D/servo/src/avr/Servo.cpp -o $O/servo.o
avr-g++ $X -c $C/libraries/SoftwareSerial/src/SoftwareSerial.cpp -o $O/ss.o
mkdir $O/a
for f in $C/cores/arduino/*.c; do avr-gcc $F -std=gnu11 -fno-fat-lto-objects -c $f -o $O/a/$(basename $f).o; done
for f in $C/cores/arduino/*.cpp; do avr-g++ $X -c $f -o $O/a/$(basename $f).o; done
avr-gcc $F -x assembler-with-cpp -c $C/cores/arduino/wiring_pulse.S -o $O/a/wp.o
avr-gcc-ar rcs $O/core.a $O/a/*.o
avr-gcc -w -Os -g -flto -fuse-linker-plugin -Wl,--gc-sections -mmcu=atmega328p -o $O/s.elf $O/s.o $O/servo.o $O/ss.o $O/core.a -lm
avr-objcopy -O ihex -R .eeprom $O/s.elf "$OUT"
avr-size $O/s.elf
