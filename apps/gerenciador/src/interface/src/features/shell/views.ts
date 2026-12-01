// Each screen has the top (title and buttons) and the body.
import type { FC } from 'react'
import type { View } from '../../state/store'
import { ActivityBody, ActivityTop } from '../activity/ActivityScreen'
import { DiscoverBody, DiscoverTop } from '../discover/DiscoverScreen'
import { InstalledBody, InstalledTop } from '../installed/InstalledScreen'
import { PacksBody, PacksTop } from '../packs/PacksScreen'
import { PcBody, PcTop } from '../pc/PcScreen'
import { SettingsBody, SettingsTop } from '../settings/SettingsScreen'
import { UsageBody, UsageTop } from '../usage/UsageScreen'
import { WebBody, WebTop } from '../web/WebScreen'

export const VIEWS: Record<View, { Top: FC; Body: FC }> = {
  installed: { Top: InstalledTop, Body: InstalledBody },
  web: { Top: WebTop, Body: WebBody },
  discover: { Top: DiscoverTop, Body: DiscoverBody },
  packs: { Top: PacksTop, Body: PacksBody },
  usage: { Top: UsageTop, Body: UsageBody },
  activity: { Top: ActivityTop, Body: ActivityBody },
  pc: { Top: PcTop, Body: PcBody },
  settings: { Top: SettingsTop, Body: SettingsBody },
}
