/**
 * A real photo of each airport, for the card that opens over its pin.
 * The ones left out keep the plane sign, which is the fallback by design.
 */
const PHOTOS: Record<string, string> = {
  RAK: "/photos/airports/rak.jpg",
  CMN: "/photos/airports/cmn.jpg",
  RBA: "/photos/airports/rba.jpg",
  FEZ: "/photos/airports/fez.jpg",
  TNG: "/photos/airports/tng.jpg",
  TTU: "/photos/airports/ttu.jpg",
  AGA: "/photos/airports/aga.jpg",
  ESU: "/photos/airports/esu.jpg",
  ERH: "/photos/airports/erh.jpg",
  NDR: "/photos/airports/ndr.jpg",
  OUD: "/photos/airports/oud.jpg",
  EUN: "/photos/airports/eun.jpg",
  VIL: "/photos/airports/vil.jpg",
  AHU: "/photos/airports/ahu.jpg",
  BEM: "/photos/airports/bem.jpg",
  GLN: "/photos/airports/gln.jpg",
}

export const airportPhoto = (code: string): string | undefined => PHOTOS[code]
