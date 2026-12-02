import { Inject, Injectable, Logger } from '@nestjs/common'
import type { Novu } from '@novu/api'

import {
  DomainNotifier,
  type NotificationRequest,
  type NotificationResult
} from '@/core/domain/notifications/domain-notifier.interface'

import { NOVU_CLIENT, toSubscriberId } from './novu.client'

/**
 * Tira os campos `null` do payload. O schema do workflow no Novu tipa cada campo
 * (ex.: `kmRemaining: number`) e rejeita o trigger inteiro com `null`; campo
 * ausente passa e vira vazio no template. Ex.: plano só por tempo não tem km.
 */
function omitNull<T extends Record<string, unknown>>(payload: T) {
  return Object.fromEntries(
    Object.entries(payload).filter(([, value]) => value !== null)
  )
}

/**
 * Dispara workflows do Novu. Sem `NOVU_SECRET_KEY` vira no-op (`skipped`);
 * falha do Novu vira `failed` com log, sem lançar.
 */
@Injectable()
export class NovuNotifier implements DomainNotifier {
  private readonly logger = new Logger(NovuNotifier.name)

  constructor(@Inject(NOVU_CLIENT) private readonly novu: Novu | null) {}

  async send<TPayload extends Record<string, unknown>>({
    workflow,
    to,
    payload,
    transactionId
  }: NotificationRequest<TPayload>): Promise<NotificationResult> {
    const subscriberId = toSubscriberId(to.subscriberId)

    if (!this.novu) {
      this.logger.log(
        `Notifications disabled (NOVU_SECRET_KEY not set). Skipping "${workflow}" to ${subscriberId}.`
      )
      return 'skipped'
    }

    try {
      const { result } = await this.novu.trigger({
        workflowId: workflow,
        to: {
          subscriberId,
          ...(to.email && { email: to.email }),
          ...(to.name && { firstName: to.name })
        },
        payload: omitNull(payload),
        ...(transactionId && { transactionId })
      })

      // Ex.: workflow ainda não criado ou inativo no painel do Novu
      if (!result.acknowledged || result.status !== 'processed') {
        this.logger.warn(
          `Novu did not process "${workflow}" (status: ${result.status}${result.error?.length ? `, ${result.error.join('; ')}` : ''}).`
        )
        return 'failed'
      }

      return 'sent'
    } catch (error) {
      this.logger.error(
        `Failed to send "${workflow}" to ${subscriberId}`,
        error instanceof Error ? error.stack : error
      )
      return 'failed'
    }
  }
}
