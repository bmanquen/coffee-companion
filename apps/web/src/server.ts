// eslint-disable-next-line import/order -- Sentry must initialise before the handler's modules load
import { logger } from './instrument.server'

import * as Sentry from '@sentry/tanstackstart-react'
import handler, { createServerEntry } from '@tanstack/react-start/server-entry'
import { withCanonicalHost } from './lib/canonical-host'
import { withRequestLog } from './lib/request-log'

export default createServerEntry(
  withRequestLog(
    withCanonicalHost(
      Sentry.wrapFetchWithSentry({
        fetch(request, opts) {
          return handler.fetch(request, opts)
        },
      }),
      process.env.BETTER_AUTH_URL,
    ),
    {
      log: (record) => logger.info(record, 'request'),
      tag: (id) => Sentry.getIsolationScope().setTag('request_id', id),
    },
  ),
)
