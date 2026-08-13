// Shared types mirror the web app's types.
export interface Coordinates {
  lat: number
  lng: number
}

export interface Site {
  id: string
  name: string
  category: string
  location: Coordinates
  radius: number
  beaconId?: string
  story: string
  xp: number
}

export interface UserProfile {
  id: string
  name: string
  avatar: string
  bio: string
  work: string
  interests: string
  qrToken: string
  xp: number
  title: string
  unlockedSites: number
}

export interface MysteryPerson {
  id: string
  coords: Coordinates
  distance: number
  beaconId?: string
}

export interface Connection {
  id: string
  name: string
  avatar: string
  bio: string
  work: string
  interests: string
  revealedAt: number
}

export interface RankingEntry {
  id: string
  name: string
  avatar: string
  xp: number
  title: string
  unlockedSites: number
}

export type ArModelKind = 'cup' | 'empanada' | 'dedo' | 'carimanola'

export type CollectibleTag = 'cafe' | 'frito'

export interface Mission {
  id: string
  name: string
  description: string
  type: 'collect'
  location: Coordinates
  radius: number
  beaconId?: string
  target: number
  requestedObject: string
  rewardArModel: ArModelKind
  collectibleTag: CollectibleTag
  xpReward: number
}
