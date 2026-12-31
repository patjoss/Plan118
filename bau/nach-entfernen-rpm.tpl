#!/bin/bash

# rpm ruft dies auch beim Aktualisieren auf, erst nach der Installation der neuen Version.
# $1 ist die Zahl der verbleibenden Versionen: Dann gehört der Link schon der neuen und bleibt.
if [ "$1" != 0 ]; then
    exit 0
fi

if type update-alternatives >/dev/null 2>&1; then
    update-alternatives --remove '${executable}' '/opt/${sanitizedProductName}/${executable}'
else
    rm -f '/usr/bin/${executable}'
fi
