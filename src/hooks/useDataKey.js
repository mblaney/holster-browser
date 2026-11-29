import {useEffect, useState} from "react"

// Returns the data key holster-router shares with this account when its
// dataKeys option is set, or null until it's available. It's in SEA's pair
// format, so it can be passed straight to SEA.encrypt and SEA.decrypt. The
// host can also read it, and re-shares it when a password reset changes the
// account's keys, so data encrypted with it stays readable.
export function useDataKey(holster, user, host, code) {
  const [dataKey, setDataKey] = useState(null)

  useEffect(() => {
    if (!host || !code || !user.is) return

    let secret = null
    const update = async enc => {
      if (!enc) return

      if (!secret) {
        const epub = await user.get([host, "epub"])
        secret = await holster.SEA.secret({epub}, user.is)
      }
      const key = await holster.SEA.decrypt(enc, secret)
      if (key) setDataKey({epriv: key})
    }

    user.get([host, "shared"]).next("data_key").next(code).on(update, true)

    return () => {
      user.get([host, "shared"]).next("data_key").next(code).off(update)
    }
  }, [holster, user, host, code])

  return dataKey
}
