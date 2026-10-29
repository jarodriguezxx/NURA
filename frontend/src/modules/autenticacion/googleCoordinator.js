// One GIS initialization and one single-use challenge per document.
export function createGoogleCoordinator(prepare, now = Date.now) {
  let preparation
  let current
  let clicked
  let expiresAt = 0
  let consumed = false
  function fresh() { return !consumed && now() < expiresAt }
  return {
    async attach(container, handler, options) {
      if (!preparation) {
        preparation = prepare().then(({ google, config, challenge }) => {
          if (!config.enabled) return { enabled: false }
          expiresAt = now() + challenge.expires_in * 1000 - 15000
          google.initialize({
            client_id: config.client_id, nonce: challenge.nonce, ux_mode: 'popup', auto_select: false,
            callback: result => {
              const owner = clicked
              clicked = undefined
              if (owner && owner === current && fresh()) owner.handler(result)
            },
          })
          return { enabled: true, google }
        }).catch(error => { preparation = undefined; throw error })
      }
      const prepared = await preparation
      if (!prepared.enabled) return { unavailable: true }
      if (!fresh()) return { refresh: true }
      const owner = { handler }
      current = owner
      container.replaceChildren()
      prepared.google.renderButton(container, { ...options, click_listener: () => { clicked = current === owner ? owner : undefined } })
      return {
        expiresAt,
        detach() { if (current === owner) current = undefined },
      }
    },
    consume() { consumed = true },
    needsRefresh() { return Boolean(preparation) && !fresh() },
  }
}
