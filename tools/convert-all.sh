#!/bin/sh
# Rebuild designs/*.pantry.json from 3D Builds project folders. $1 = folder that holds <slug>/project and built/<slug>.json
W=$1; here=$(dirname "$0")
conv(){ python3 "$here/convert.py" "$W/$1/project" "$W/built/$1.json" "$here/../designs/$2.pantry.json" "$@" | sed 's/^/  /'; }
c(){ slug=$1; out=$2; shift 2; python3 "$here/convert.py" "$W/$slug/project" "$W/built/$slug.json" "$here/../designs/$out.pantry.json" "$@"; }
c a4371a5d-1ae9-4021-8749-cc2f2d061268 01-open-shelves floor=99% fit=38 grab=34
c 7cf1e7f0-b0b5-48c0-82bf-ac54a19617be 02-handled-bins fit=38
c 16688e80-a0d7-487f-8654-4551c5e16d1a 03-pull-out-trays floor=82% fit=38 grab=38
c 11fd7934-3f9a-41da-bb99-cf4682b4636b 04-stepped-risers floor=99% fit=38 grab=24
c 3df84c9d-821e-43a8-8bec-7f18187957cc 05-twin-turntables floor=64% fit=26 grab=25
c 03d0472a-fe51-4c72-af27-770635158189 06-rotating-boxes floor=56% fit=28 grab=24
c 79084ab7-e52f-4adf-9616-c860750a2f3f 07-flat-loop-carousel floor=38% fit=22 grab=11
c 64549581-9b6d-494b-aede-377fdfd5c054 08-tall-loop-carousel floor=51% fit=17 grab=4
c 15dbf6d8-64c8-4c02-aab1-6ccff91db478 09-door-racks floor=89% fit=38 grab=35
c 1616f91e-7cd8-44d5-bd9a-b7a2bebb4f5a 10-pull-out-towers floor=88% fit=36 grab=36
c 6d55762d-37fd-4ec7-aca3-23f5dcfce519 11-low-loop-carousel floor=45% fit=19 grab=13
