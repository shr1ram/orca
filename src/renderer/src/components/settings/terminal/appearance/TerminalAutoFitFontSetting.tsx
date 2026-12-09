import type { GlobalSettings } from '../../../../../../shared/settings/global-settings-types'
import { Switch } from '../../../ui/switch'
import { NumberField, SettingsRow } from '../../form-controls/SettingsFormControls'
import { SearchableSetting } from '../../section-layout/SearchableSetting'
import { useTranslate } from '@/i18n/use-translate'
import { DEFAULT_TERMINAL_AUTO_FIT } from '@/lib/pane-manager/terminal-fit/terminal-auto-fit-font'

export function TerminalAutoFitFontSetting({
  settings,
  updateSettings,
  forceVisible = false
}: {
  settings: GlobalSettings
  updateSettings: (updates: Partial<GlobalSettings>) => void
  forceVisible?: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const enabled = settings.terminalAutoFitFont !== false
  const label = t('settings.terminal.autoFit.title', 'Shrink text in narrow panes')
  const description = t(
    'settings.terminal.autoFit.description',
    'A pane narrower than the minimum columns uses a smaller font instead of wrapping, and returns to the font size above when it is wide enough again.'
  )
  return (
    <SearchableSetting
      title={label}
      description={description}
      keywords={['terminal', 'font', 'columns', 'narrow', 'fit', 'grid', 'split']}
      forceVisible={forceVisible}
    >
      <SettingsRow
        label={label}
        description={description}
        control={
          <Switch
            aria-label={label}
            checked={enabled}
            onCheckedChange={(checked) => updateSettings({ terminalAutoFitFont: checked })}
          />
        }
      />
      {enabled ? (
        <div className="ml-4 space-y-3 border-l border-border pl-4">
          <NumberField
            className="py-0"
            label={t('settings.terminal.autoFit.minColumns', 'Minimum columns')}
            value={settings.terminalAutoFitMinColumns ?? DEFAULT_TERMINAL_AUTO_FIT.minColumns}
            min={20}
            max={300}
            integer
            onChange={(value) => updateSettings({ terminalAutoFitMinColumns: value })}
          />
          <NumberField
            className="py-0"
            label={t('settings.terminal.autoFit.minFontSize', 'Smallest font size')}
            value={settings.terminalAutoFitMinFontSize ?? DEFAULT_TERMINAL_AUTO_FIT.minFontSize}
            min={6}
            max={24}
            integer
            suffix="px"
            onChange={(value) => updateSettings({ terminalAutoFitMinFontSize: value })}
          />
        </div>
      ) : null}
    </SearchableSetting>
  )
}
