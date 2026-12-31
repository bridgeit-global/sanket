'use client';

import { useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, Loader2, Sparkles } from 'lucide-react';
import { selectClass } from '@/components/invitations/invitation-view';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useTranslations } from '@/hooks/use-translations';
import {
  ATTENDANCE,
  DISPATCH_MODES,
  messagePhone,
  RSVP_CHANNELS,
  type Attendance,
  type DispatchMode,
  type RsvpChannel,
  type RsvpKind,
  type RsvpLocale,
} from '@/lib/invitations/options';
import type { InvitationAction } from '@/lib/invitations/request';
import type { InvitationDetail } from '@/lib/invitations/service';

type Programme = InvitationDetail['programmes'][number];
type Message = Programme['messages'][number];
type Letter = Programme['letters'][number];
type Act = (action: InvitationAction, name?: string) => Promise<boolean>;

const minutes = (time: string) => {
  const match = time.match(/^(\d{1,2}):(\d{2})/);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
};

export function ProgrammeActions({
  invitation,
  programme,
  busy,
  act,
}: {
  invitation: InvitationDetail;
  programme: Programme;
  busy: string | null;
  act: Act;
}) {
  const { t } = useTranslations();
  const [attendance, setAttendance] = useState<Attendance>(
    programme.attendance === 'pending' ? 'accepted' : programme.attendance,
  );
  const [arrivalTime, setArrivalTime] = useState(programme.arrivalTime);
  const [representative, setRepresentative] = useState(programme.representative);
  const linkable = programme.sameDay.filter((item) =>
    invitation.duplicates.some((other) => other.kind === 'programme' && other.id === item.id),
  );
  const [linkTo, setLinkTo] = useState(linkable[0]?.id ?? '');
  const [kind, setKind] = useState<RsvpKind | ''>('');
  const [locale, setLocale] = useState<RsvpLocale>(
    invitation.language === 'ur' ? 'hi' : invitation.language,
  );
  const [skipReason, setSkipReason] = useState('');
  const disabled = Boolean(busy);
  const start = minutes(arrivalTime || programme.startTime);
  const chosenKind =
    kind && programme.rsvpKinds.includes(kind)
      ? kind
      : (programme.rsvpKinds.find((item) => item !== 'acknowledgement' && item !== 'details_request') ??
        programme.rsvpKinds[0]);

  return (
    <Card>
      <CardHeader className="p-4">
        <CardTitle className="flex flex-wrap items-center gap-2 text-base">
          {programme.title}
          <Badge variant={programme.attendance === 'pending' ? 'default' : 'secondary'}>
            {t(`invitations.attendance.${programme.attendance}`)}
          </Badge>
        </CardTitle>
        <p className="break-words text-sm text-muted-foreground">
          {[
            t(`invitations.occasion.${programme.occasion}`),
            programme.date?.split('-').reverse().join('/'),
            [programme.startTime, programme.endTime].filter(Boolean).join('–'),
            programme.venue,
            programme.address,
            programme.invitedAs,
            t(`invitations.person.${programme.person}`),
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
        {programme.mapUrl ? (
          <a
            className="text-sm underline"
            href={programme.mapUrl}
            target="_blank"
            rel="noreferrer noopener"
          >
            {t('invitations.openMap')}
          </a>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-6 p-4 pt-0">
        <section className="space-y-3">
          <h3 className="text-sm font-semibold">{t('invitations.decision')}</h3>
          {programme.sameDay.length > 0 ? (
            <div className="text-sm">
              <p className="text-muted-foreground">{t('invitations.sameDay')}</p>
              <ul>
                {programme.sameDay.map((item) => {
                  const other = minutes(item.time);
                  const close =
                    item.person === programme.person &&
                    start !== null &&
                    other !== null &&
                    Math.abs(start - other) < 60;
                  return (
                    <li key={item.id} className={close ? 'text-destructive' : undefined}>
                      {item.time} {item.title}
                      {close ? ` (${t('invitations.close')})` : ''}
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}
          {invitation.isAdmin ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor={`${programme.id}-attendance`}>{t('invitations.fields.attendance')}</Label>
                <select
                  id={`${programme.id}-attendance`}
                  className={selectClass}
                  value={attendance}
                  onChange={(event) => setAttendance(event.target.value as Attendance)}
                >
                  {ATTENDANCE.map((key) => (
                    <option key={key} value={key}>
                      {t(`invitations.attendance.${key}`)}
                    </option>
                  ))}
                </select>
              </div>
              {attendance === 'accepted' ? (
                <div className="space-y-1">
                  <Label htmlFor={`${programme.id}-arrival`}>{t('invitations.fields.arrivalTime')}</Label>
                  <Input
                    id={`${programme.id}-arrival`}
                    type="time"
                    value={arrivalTime}
                    onChange={(event) => setArrivalTime(event.target.value)}
                  />
                </div>
              ) : null}
              {attendance === 'representative' ? (
                <div className="space-y-1">
                  <Label htmlFor={`${programme.id}-rep`}>{t('invitations.fields.representative')}</Label>
                  <Input
                    id={`${programme.id}-rep`}
                    value={representative}
                    maxLength={200}
                    onChange={(event) => setRepresentative(event.target.value)}
                  />
                </div>
              ) : null}
              {attendance === 'accepted' && !programme.dailyProgrammeId && linkable.length > 0 ? (
                <div className="space-y-1 sm:col-span-2">
                  <Label htmlFor={`${programme.id}-link`}>{t('invitations.alreadyTyped')}</Label>
                  <select
                    id={`${programme.id}-link`}
                    className={selectClass}
                    value={linkTo}
                    onChange={(event) => setLinkTo(event.target.value)}
                  >
                    {linkable.map((item) => (
                      <option key={item.id} value={item.id}>
                        {t('invitations.linkTo', { title: `${item.time} ${item.title}` })}
                      </option>
                    ))}
                    <option value="">{t('invitations.addNew')}</option>
                  </select>
                </div>
              ) : null}
              <div className="sm:col-span-2">
                <Button
                  disabled={disabled}
                  onClick={() =>
                    void act({
                      action: 'decide',
                      programmeId: programme.id,
                      attendance,
                      arrivalTime: attendance === 'accepted' ? arrivalTime : '',
                      representative: attendance === 'representative' ? representative : '',
                      dailyProgrammeId: attendance === 'accepted' && linkTo ? linkTo : null,
                    })
                  }
                >
                  {busy === 'decide' ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
                  {t('invitations.saveDecision')}
                </Button>
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">{t('invitations.adminDecides')}</p>
          )}
          {programme.dailyProgrammeId ? (
            <p className="text-sm">
              <Link
                className="underline"
                href={`/modules/daily-programme?start=${programme.date}&end=${programme.date}`}
              >
                {t('invitations.inProgramme')}
              </Link>
            </p>
          ) : null}
        </section>

        <section className="space-y-3">
          <h3 className="text-sm font-semibold">{t('invitations.rsvp.title')}</h3>
          {programme.messages
            .filter((message) => message.status !== 'cancelled')
            .map((message) => (
              <RsvpMessage
                key={message.id}
                message={message}
                invitation={invitation}
                disabled={disabled}
                act={act}
              />
            ))}
          {chosenKind ? (
            <div className="flex flex-col gap-2 sm:flex-row">
              <select
                aria-label={t('invitations.rsvp.kind')}
                className={selectClass}
                value={chosenKind}
                onChange={(event) => setKind(event.target.value as RsvpKind)}
              >
                {programme.rsvpKinds.map((key) => (
                  <option key={key} value={key}>
                    {t(`invitations.rsvp.kinds.${key}`)}
                  </option>
                ))}
              </select>
              <select
                aria-label={t('invitations.fields.language')}
                className={selectClass}
                value={locale}
                onChange={(event) => setLocale(event.target.value as RsvpLocale)}
              >
                {(['mr', 'hi', 'en'] as const).map((key) => (
                  <option key={key} value={key}>
                    {t(`invitations.language.${key}`)}
                  </option>
                ))}
              </select>
              <Button
                variant="outline"
                disabled={disabled}
                onClick={() =>
                  void act({
                    action: 'rsvp_create',
                    programmeId: programme.id,
                    kind: chosenKind,
                    locale,
                  })
                }
              >
                {t('invitations.rsvp.prepare')}
              </Button>
            </div>
          ) : null}
        </section>

        <section className="space-y-3">
          <h3 className="text-sm font-semibold">{t('invitations.letters.title')}</h3>
          {programme.letterSkipReason ? (
            <p className="text-sm">
              {t('invitations.letters.skipped', { reason: programme.letterSkipReason })}
            </p>
          ) : programme.recipients.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('invitations.letters.noRecipient')}</p>
          ) : (
            programme.recipients.map((recipient, index) => {
              const letter = programme.letters.find((item) => item.recipient === recipient.name);
              const covering = invitation.programmes.find(
                (other) =>
                  other.id !== programme.id &&
                  other.letters.some(
                    (item) => item.recipient === recipient.name && item.status !== 'discarded',
                  ),
              );
              if (!letter && covering) {
                return (
                  <p key={recipient.name} className="rounded-md border p-3 text-sm">
                    {t('invitations.letters.covered', {
                      name: recipient.name,
                      title: covering.title,
                    })}
                  </p>
                );
              }
              return letter && letter.status !== 'discarded' ? (
                <LetterRow key={recipient.name} letter={letter} disabled={disabled} busy={busy} act={act} />
              ) : (
                <div
                  key={recipient.name}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3 text-sm"
                >
                  <span className="min-w-0 break-words">
                    {[recipient.name, recipient.designation].filter(Boolean).join(', ')}
                  </span>
                  {invitation.canDraft ? (
                    <Button
                      size="sm"
                      disabled={disabled}
                      onClick={() =>
                        void act(
                          {
                            action: 'letters_prepare',
                            programmeId: programme.id,
                            recipientIndex: index,
                          },
                          `letter-${programme.id}-${index}`,
                        )
                      }
                    >
                      {busy === `letter-${programme.id}-${index}` ? (
                        <Loader2 className="mr-2 size-4 animate-spin" />
                      ) : (
                        <Sparkles className="mr-2 size-4" />
                      )}
                      {t('invitations.letters.prepare')}
                    </Button>
                  ) : (
                    <span className="text-muted-foreground">{t('invitations.letters.noAccess')}</span>
                  )}
                </div>
              );
            })
          )}
          {invitation.isAdmin ? (
            <div className="flex flex-col gap-2 sm:flex-row">
              {programme.letterSkipReason ? null : (
                <Input
                  aria-label={t('invitations.letters.skipReason')}
                  placeholder={t('invitations.letters.skipReason')}
                  value={skipReason}
                  maxLength={300}
                  onChange={(event) => setSkipReason(event.target.value)}
                />
              )}
              <Button
                variant="ghost"
                size="sm"
                disabled={disabled || (!programme.letterSkipReason && !skipReason.trim())}
                onClick={() =>
                  void act({
                    action: 'letters_skip',
                    programmeId: programme.id,
                    reason: programme.letterSkipReason ? '' : skipReason,
                  })
                }
              >
                {t(
                  programme.letterSkipReason
                    ? 'invitations.letters.needed'
                    : 'invitations.letters.skip',
                )}
              </Button>
            </div>
          ) : null}
        </section>
      </CardContent>
    </Card>
  );
}

function RsvpMessage({
  message,
  invitation,
  disabled,
  act,
}: {
  message: Message;
  invitation: InvitationDetail;
  disabled: boolean;
  act: Act;
}) {
  const { t } = useTranslations();
  const [body, setBody] = useState(message.body);
  const [channel, setChannel] = useState<RsvpChannel>('whatsapp');
  const [reply, setReply] = useState('');
  const phone = messagePhone(invitation.contactPhone);
  const text = encodeURIComponent(message.body);
  const link =
    channel === 'whatsapp' && phone
      ? `https://wa.me/${phone}?text=${text}`
      : channel === 'sms' && phone
        ? `sms:+${phone}?&body=${text}`
        : channel === 'email' && invitation.contactEmail
          ? `mailto:${invitation.contactEmail}?subject=${encodeURIComponent(t('invitations.rsvp.subject'))}&body=${text}`
          : channel === 'phone' && phone
            ? `tel:+${phone}`
            : null;
  const mayApprove = !message.needsApproval || invitation.isAdmin;

  return (
    <div className="space-y-2 rounded-md border p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2 font-medium">
        {t(`invitations.rsvp.kinds.${message.kind}`)}
        <Badge variant={message.status === 'failed' ? 'destructive' : 'secondary'}>
          {t(`invitations.rsvp.status.${message.status}`)}
        </Badge>
        {message.channel ? (
          <span className="font-normal text-muted-foreground">
            {t(`invitations.channel.${message.channel}`)}
          </span>
        ) : null}
      </div>
      {message.status === 'draft' && mayApprove ? (
        <Textarea
          aria-label={t(`invitations.rsvp.kinds.${message.kind}`)}
          rows={5}
          maxLength={3000}
          value={body}
          onChange={(event) => setBody(event.target.value)}
        />
      ) : (
        <p className="whitespace-pre-line break-words">{message.body}</p>
      )}
      {message.status === 'draft' ? (
        <div className="flex flex-wrap items-center gap-2">
          {mayApprove ? (
            <Button
              size="sm"
              disabled={disabled || !body.trim()}
              onClick={() => void act({ action: 'rsvp_approve', messageId: message.id, body })}
            >
              {t(message.needsApproval ? 'invitations.rsvp.approve' : 'invitations.rsvp.ready')}
            </Button>
          ) : (
            <span className="text-muted-foreground">{t('invitations.rsvp.adminApproves')}</span>
          )}
          <Button
            size="sm"
            variant="ghost"
            disabled={disabled}
            onClick={() => void act({ action: 'rsvp_cancel', messageId: message.id })}
          >
            {t('invitations.remove')}
          </Button>
        </div>
      ) : null}
      {message.status === 'approved' ? (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label={t('invitations.rsvp.channel')}
              className={`${selectClass} sm:w-40`}
              value={channel}
              onChange={(event) => setChannel(event.target.value as RsvpChannel)}
            >
              {RSVP_CHANNELS.map((key) => (
                <option key={key} value={key}>
                  {t(`invitations.channel.${key}`)}
                </option>
              ))}
            </select>
            {link ? (
              <Button size="sm" asChild>
                <a href={link} target="_blank" rel="noreferrer">
                  {t('invitations.rsvp.open')}
                </a>
              </Button>
            ) : null}
            {(['sent', 'failed'] as const).map((result) => (
              <Button
                key={result}
                size="sm"
                variant="outline"
                disabled={disabled}
                onClick={() =>
                  void act({
                    action: 'rsvp_sent',
                    messageId: message.id,
                    channel,
                    failed: result === 'failed',
                  })
                }
              >
                {t(result === 'sent' ? 'invitations.rsvp.markSent' : 'invitations.rsvp.markFailed')}
              </Button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">{t('invitations.rsvp.byHand')}</p>
        </div>
      ) : null}
      {message.reply ? (
        <p className="break-words">{t('invitations.rsvp.replied', { text: message.reply })}</p>
      ) : message.status === 'sent' ? (
        <div className="flex gap-2">
          <Input
            aria-label={t('invitations.rsvp.reply')}
            placeholder={t('invitations.rsvp.reply')}
            value={reply}
            maxLength={2000}
            onChange={(event) => setReply(event.target.value)}
          />
          <Button
            size="sm"
            variant="outline"
            disabled={disabled || !reply.trim()}
            onClick={() => void act({ action: 'rsvp_reply', messageId: message.id, reply })}
          >
            {t('common.save')}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function LetterRow({
  letter,
  disabled,
  busy,
  act,
}: {
  letter: Letter;
  disabled: boolean;
  busy: string | null;
  act: Act;
}) {
  const { t } = useTranslations();
  const [mode, setMode] = useState<DispatchMode>('hand');
  return (
    <div className="space-y-2 rounded-md border p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2 font-medium">
        {letter.recipient}
        <Badge variant="secondary">
          {letter.status ? t(`invitations.letters.status.${letter.status}`) : t('invitations.reading')}
        </Badge>
        {letter.refNo ? <span className="font-normal">{letter.refNo}</span> : null}
      </div>
      {letter.subject ? <p className="font-medium">{letter.subject}</p> : null}
      {letter.paragraphs.map((paragraph) => (
        <p key={paragraph} className="whitespace-pre-line break-words">
          {paragraph}
        </p>
      ))}
      {letter.verification.length > 0 && letter.status === 'draft' ? (
        <ul className="list-disc rounded-md bg-amber-500/10 p-2 pl-6">
          {letter.verification.map((item) => (
            <li key={`${item.kind}-${item.text}`} className="break-words">
              <AlertTriangle className="mr-1 inline size-3" />
              {item.text}
            </li>
          ))}
        </ul>
      ) : null}
      {letter.canOpen && letter.draftId ? (
        <div className="flex flex-wrap gap-2">
          {letter.status === 'draft' || letter.status === 'changes_requested' ? (
            <Button
              size="sm"
              disabled={disabled}
              onClick={() => void act({ action: 'letter_submit', letterId: letter.id })}
            >
              {busy === 'letter_submit' ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
              {t('invitations.letters.submit')}
            </Button>
          ) : null}
          {letter.status !== 'registered' && letter.status !== 'in_review' ? (
            <Button size="sm" variant="outline" asChild>
              <Link href={`/modules/draft-letters?draftId=${letter.draftId}`}>
                {t(letter.status === 'approved' ? 'invitations.letters.register' : 'invitations.letters.edit')}
              </Link>
            </Button>
          ) : null}
        </div>
      ) : null}
      {letter.dispatches.map((item, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: append-only history
        <p key={index} className="text-muted-foreground">
          {[
            t(`invitations.channel.${item.mode}`),
            t(`invitations.dispatch.${item.status}`),
            item.sent_on.split('-').reverse().join('/'),
          ].join(' · ')}
        </p>
      ))}
      {letter.status === 'registered' ? (
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label={t('invitations.dispatch.mode')}
            className={`${selectClass} sm:w-48`}
            value={mode}
            onChange={(event) => setMode(event.target.value as DispatchMode)}
          >
            {DISPATCH_MODES.map((key) => (
              <option key={key} value={key}>
                {t(`invitations.channel.${key}`)}
              </option>
            ))}
          </select>
          {(['sent', 'delivered', 'failed'] as const).map((status) => (
            <Button
              key={status}
              size="sm"
              variant="outline"
              disabled={disabled}
              onClick={() =>
                void act({ action: 'dispatch', letterId: letter.id, mode, status, note: '' })
              }
            >
              {t(`invitations.dispatch.${status}`)}
            </Button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
