// Fork: a screen that opens over the app the way a sheet does (useUI.openSheet kind 'page'),
// for what used to be a sheet two or three screens long: the exercise card, the exercise picker,
// an exercise's settings in a day, a past workout. It stacks with sheets, so it opens from a
// workout or a picker without leaving them, and Android back closes it like any sheet.
import { useUI } from '../store/useUI.js'
import { t } from '../lib/i18n.js'
import Icon from './Icon.jsx'

export const openPage = render => useUI.getState().openSheet(render, { kind: 'page' })

// The head of such a screen, in Home's parts: a round back button, the title, round actions.
export function PageHead({ title, sub, close, children, titleClass = '', as: H = 'h2' }) {
  return <div className="pg-head">
    <button className="hm-rb pg-back" aria-label={t('Back')} onClick={close}><Icon name="chevronLeft" /></button>
    <div className="pg-title"><H className={'pg-h ' + titleClass}>{title}</H>{sub && <div className="pg-sub">{sub}</div>}</div>
    {children}
  </div>
}
