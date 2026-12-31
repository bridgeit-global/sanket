'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, ArrowLeft, FileText, Loader2, Plus, Sparkles, Trash2 } from 'lucide-react';
import { ProgrammeActions } from '@/components/invitations/programme-actions';
import { toast } from '@/components/toast';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DmyDateInput } from '@/components/ui/dmy-date-input';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useTranslations } from '@/hooks/use-translations';
import { requestJson } from '@/lib/client-request';
import { LANGUAGES, OCCASIONS } from '@/lib/invitations/options';
import type { InvitationAction, InvitationDetails } from '@/lib/invitations/request';
import type { InvitationDetail } from '@/lib/invitations/service';
import { fileUrlsToImages } from '@/lib/pdf/page-images';

export const selectClass =
  'h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

const day = (date: string | null) => (date ? date.split('-').reverse().join('/') : '');

type Programme = InvitationDetails['programmes'][number];

const emptyProgramme = (): Programme => ({
  id: null,
  title: '',
  occasion: 'other',
  date: null,
  startTime: '',
  endTime: '',
  venue: '',
  address: '',
  mapUrl: '',
  invitedAs: '',
  person: 'SANA',
  recipients: [],
});

const toForm = (detail: InvitationDetail): InvitationDetails => ({
  language: detail.language,
  organiser: detail.organiser,
  contactPerson: detail.contactPerson,
  contactPhone: detail.contactPhone,
  contactEmail: detail.contactEmail,
  rsvpBy: detail.rsvpBy,
  remarks: detail.remarks,
  programmes: detail.programmes.length
    ? detail.programmes.map((item) => ({
        id: item.id,
        title: item.title,
        occasion: item.occasion,
        date: item.date,
        startTime: item.startTime,
        endTime: item.endTime,
        venue: item.venue,
        address: item.address,
        mapUrl: item.mapUrl,
        invitedAs: item.invitedAs,
        person: item.person,
        recipients: item.recipients,
      }))
    : [emptyProgramme()],
});

export function InvitationView({
  id,
  onBack,
  showError,
}: {
  id: string;
  onBack: () => void;
  showError: (error: unknown) => void;
}) {
  const { t } = useTranslations();
  const [detail, setDetail] = useState<InvitationDetail | null>(null);
  const [form, setForm] = useState<InvitationDetails | null>(null);
  const [editing, setEditing] = useState(false);
  const [notDuplicate, setNotDuplicate] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const accept = useCallback((next: InvitationDetail) => {
    setDetail(next);
    setForm(toForm(next));
  }, []);

  useEffect(() => {
    requestJson<InvitationDetail>(`/api/invitations/${id}`)
      .then(accept)
      .catch((error) => {
        showError(error);
        onBack();
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const act = useCallback(
    async (action: InvitationAction, name: string = action.action): Promise<boolean> => {
      setBusy(name);
      try {
        accept(await requestJson<InvitationDetail>(`/api/invitations/${id}`, action));
        return true;
      } catch (error) {
        showError(error);
        // Someone else may have changed it, so show the current state.
        await requestJson<InvitationDetail>(`/api/invitations/${id}`)
          .then(setDetail)
          .catch(() => undefined);
        return false;
      } finally {
        setBusy(null);
      }
    },
    [id, accept, showError],
  );

  if (!detail || !form) {
    return <Loader2 className="mx-auto size-6 animate-spin text-muted-foreground" />;
  }

  const read = async () => {
    setBusy('read');
    try {
      const images = await fileUrlsToImages(detail.files.map((file) => file.url));
      if (await act({ action: 'read', images }, 'read')) toast.success(t('invitations.readDone'));
    } catch (error) {
      showError(error);
    } finally {
      setBusy(null);
    }
  };

  const save = async () => {
    if (await act({ action: 'verify', details: form, notDuplicate })) {
      setEditing(false);
      toast.success(t('invitations.verified'));
    }
  };

  const set = (patch: Partial<InvitationDetails>) => setForm({ ...form, ...patch });
  const setProgramme = (index: number, patch: Partial<Programme>) =>
    set({
      programmes: form.programmes.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    });
  const showForm = detail.status === 'to_verify' || editing;
  const invitationDuplicates = detail.duplicates.filter((item) => item.kind === 'invitation');

  const field = (
    fieldId: string,
    label: string,
    value: string,
    onChange: (value: string) => void,
    maxLength: number,
    type = 'text',
  ) => (
    <div className="space-y-1">
      <Label htmlFor={fieldId}>{t(`invitations.fields.${label}`)}</Label>
      <Input
        id={fieldId}
        type={type}
        value={value}
        maxLength={maxLength}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );

  return (
    <div className="space-y-4">
      <Button variant="ghost" size="sm" onClick={onBack} className="-ml-2">
        <ArrowLeft className="mr-2 size-4" />
        {t('invitations.title')}
      </Button>

      <Card>
        <CardHeader className="p-4">
          <CardTitle className="flex flex-wrap items-center gap-2 text-lg">
            {detail.programmes[0]?.title || t('invitations.newInvitation')}
            <Badge variant="secondary">{t(`invitations.status.${detail.status}`)}</Badge>
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            {t('invitations.receivedOn', { date: day(detail.receivedOn) })}
            {detail.registerEntryId ? ` · ${t('invitations.inInward')}` : ''}
          </p>
        </CardHeader>
        <CardContent className="space-y-3 p-4 pt-0">
          <div className="flex flex-wrap gap-2">
            {detail.files.map((file) => (
              <Button key={file.id} variant="outline" size="sm" asChild>
                <a href={file.url} target="_blank" rel="noreferrer">
                  <FileText className="mr-2 size-4" />
                  <span className="max-w-48 truncate">{file.name}</span>
                </a>
              </Button>
            ))}
          </div>
          {detail.originalText ? (
            <p className="max-h-48 overflow-y-auto whitespace-pre-line break-words rounded-md bg-muted p-3 text-sm">
              {detail.originalText}
            </p>
          ) : null}

          {detail.status === 'to_verify' &&
          !detail.restricted &&
          (detail.files.length > 0 || detail.originalText || detail.registerEntryId) ? (
            <div className="space-y-1">
              <Button disabled={Boolean(busy)} onClick={() => void read()}>
                {busy === 'read' ? (
                  <Loader2 className="mr-2 size-4 animate-spin" />
                ) : (
                  <Sparkles className="mr-2 size-4" />
                )}
                {t(busy === 'read' ? 'invitations.reading' : 'invitations.read')}
              </Button>
              <p className="text-xs text-muted-foreground">{t('invitations.readHint')}</p>
            </div>
          ) : null}

          {detail.uncertain.length > 0 ? (
            <div className="rounded-md border border-amber-500/50 bg-amber-500/10 p-3 text-sm">
              <p className="flex items-center gap-2 font-medium">
                <AlertTriangle className="size-4 shrink-0" />
                {t('invitations.checkThese')}
              </p>
              <ul className="mt-1 list-disc pl-5">
                {detail.uncertain.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          ) : null}

          {detail.duplicates.length > 0 ? (
            <div className="space-y-2 rounded-md border border-destructive/50 bg-destructive/5 p-3 text-sm">
              <p className="font-medium">{t('invitations.duplicates.title')}</p>
              {detail.duplicates.map((item) => (
                <div key={item.id} className="flex flex-wrap items-center justify-between gap-2">
                  <span className="min-w-0 break-words">
                    {item.title}{' '}
                    <span className="text-muted-foreground">
                      {[day(item.date), item.time, item.place, t(`invitations.duplicates.${item.kind}`)]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </span>
                  {item.kind === 'invitation' ? (
                    <span className="flex gap-2">
                      <Button size="sm" variant="outline" asChild>
                        <Link href={`?id=${item.id}`}>{t('invitations.open')}</Link>
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={Boolean(busy)}
                        onClick={() => void act({ action: 'mark_duplicate', of: item.id })}
                      >
                        {t('invitations.duplicates.mark')}
                      </Button>
                    </span>
                  ) : null}
                </div>
              ))}
              {detail.status === 'to_verify' && invitationDuplicates.length > 0 ? (
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={notDuplicate}
                    onChange={(event) => setNotDuplicate(event.target.checked)}
                  />
                  {t('invitations.duplicates.not')}
                </label>
              ) : null}
            </div>
          ) : null}
        </CardContent>
      </Card>

      {showForm ? (
        <Card>
          <CardHeader className="p-4">
            <CardTitle className="text-base">{t('invitations.details')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5 p-4 pt-0">
            {form.programmes.map((item, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: rows have no id until saved
              <fieldset key={index} className="space-y-3 rounded-md border p-3">
                <legend className="px-1 text-sm font-medium">
                  {t('invitations.programmeNumber', { number: index + 1 })}
                </legend>
                {field(`p${index}-title`, 'title', item.title, (title) => setProgramme(index, { title }), 255)}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor={`p${index}-occasion`}>{t('invitations.fields.occasion')}</Label>
                    <select
                      id={`p${index}-occasion`}
                      className={selectClass}
                      value={item.occasion}
                      onChange={(event) =>
                        setProgramme(index, { occasion: event.target.value as Programme['occasion'] })
                      }
                    >
                      {Object.keys(OCCASIONS).map((key) => (
                        <option key={key} value={key}>
                          {t(`invitations.occasion.${key}`)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={`p${index}-person`}>{t('invitations.fields.person')}</Label>
                    <select
                      id={`p${index}-person`}
                      className={selectClass}
                      value={item.person}
                      onChange={(event) =>
                        setProgramme(index, { person: event.target.value as 'SANA' | 'NAWAB' })
                      }
                    >
                      <option value="SANA">{t('invitations.person.SANA')}</option>
                      <option value="NAWAB">{t('invitations.person.NAWAB')}</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={`p${index}-date`}>{t('invitations.fields.date')}</Label>
                    <DmyDateInput
                      id={`p${index}-date`}
                      value={item.date ?? ''}
                      onValueChange={(date) => setProgramme(index, { date: date || null })}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {field(`p${index}-start`, 'startTime', item.startTime, (startTime) => setProgramme(index, { startTime }), 5, 'time')}
                    {field(`p${index}-end`, 'endTime', item.endTime, (endTime) => setProgramme(index, { endTime }), 5, 'time')}
                  </div>
                  {field(`p${index}-venue`, 'venue', item.venue, (venue) => setProgramme(index, { venue }), 300)}
                  {field(`p${index}-address`, 'address', item.address, (address) => setProgramme(index, { address }), 500)}
                  {field(`p${index}-map`, 'mapUrl', item.mapUrl, (mapUrl) => setProgramme(index, { mapUrl }), 500, 'url')}
                  {field(`p${index}-as`, 'invitedAs', item.invitedAs, (invitedAs) => setProgramme(index, { invitedAs }), 100)}
                </div>
                <div className="space-y-2">
                  <p className="text-sm font-medium">{t('invitations.recipients')}</p>
                  {item.recipients.map((recipient, r) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: rows have no id
                    <div key={r} className="grid gap-2 sm:grid-cols-[1fr_1fr_1.5fr_auto]">
                      {(['name', 'designation', 'address'] as const).map((key) => (
                        <Input
                          key={key}
                          aria-label={t(`invitations.recipient.${key}`)}
                          placeholder={t(`invitations.recipient.${key}`)}
                          value={recipient[key]}
                          maxLength={key === 'address' ? 500 : 200}
                          onChange={(event) =>
                            setProgramme(index, {
                              recipients: item.recipients.map((other, i) =>
                                i === r ? { ...other, [key]: event.target.value } : other,
                              ),
                            })
                          }
                        />
                      ))}
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={t('invitations.remove')}
                        onClick={() =>
                          setProgramme(index, {
                            recipients: item.recipients.filter((_, i) => i !== r),
                          })
                        }
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  ))}
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={item.recipients.length >= 6}
                    onClick={() =>
                      setProgramme(index, {
                        recipients: [...item.recipients, { name: '', designation: '', address: '' }],
                      })
                    }
                  >
                    <Plus className="mr-2 size-4" />
                    {t('invitations.addRecipient')}
                  </Button>
                </div>
                {form.programmes.length > 1 ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => set({ programmes: form.programmes.filter((_, i) => i !== index) })}
                  >
                    <Trash2 className="mr-2 size-4" />
                    {t('invitations.removeProgramme')}
                  </Button>
                ) : null}
              </fieldset>
            ))}
            <Button
              variant="outline"
              size="sm"
              disabled={form.programmes.length >= 8}
              onClick={() => set({ programmes: [...form.programmes, emptyProgramme()] })}
            >
              <Plus className="mr-2 size-4" />
              {t('invitations.addProgramme')}
            </Button>

            <div className="grid gap-3 sm:grid-cols-2">
              {field('organiser', 'organiser', form.organiser, (organiser) => set({ organiser }), 300)}
              {field('contact', 'contactPerson', form.contactPerson, (contactPerson) => set({ contactPerson }), 200)}
              {field('phone', 'contactPhone', form.contactPhone, (contactPhone) => set({ contactPhone }), 60, 'tel')}
              {field('email', 'contactEmail', form.contactEmail, (contactEmail) => set({ contactEmail }), 200, 'email')}
              <div className="space-y-1">
                <Label htmlFor="rsvp-by">{t('invitations.fields.rsvpBy')}</Label>
                <DmyDateInput
                  id="rsvp-by"
                  value={form.rsvpBy ?? ''}
                  onValueChange={(rsvpBy) => set({ rsvpBy: rsvpBy || null })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="language">{t('invitations.fields.language')}</Label>
                <select
                  id="language"
                  className={selectClass}
                  value={form.language}
                  onChange={(event) =>
                    set({ language: event.target.value as InvitationDetails['language'] })
                  }
                >
                  {LANGUAGES.map((key) => (
                    <option key={key} value={key}>
                      {t(`invitations.language.${key}`)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="remarks">{t('invitations.fields.remarks')}</Label>
              <Textarea
                id="remarks"
                rows={2}
                maxLength={2000}
                value={form.remarks}
                onChange={(event) => set({ remarks: event.target.value })}
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button disabled={Boolean(busy)} onClick={() => void save()}>
                {busy === 'verify' ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
                {t(editing ? 'invitations.saveChanges' : 'invitations.verify')}
              </Button>
              {editing ? (
                <Button
                  variant="outline"
                  onClick={() => {
                    setForm(toForm(detail));
                    setEditing(false);
                  }}
                >
                  {t('common.cancel')}
                </Button>
              ) : (
                <Button
                  variant="outline"
                  disabled={Boolean(busy)}
                  onClick={() => {
                    if (window.confirm(t('invitations.cancelConfirm'))) void act({ action: 'cancel' });
                  }}
                >
                  {t('invitations.cancelInvitation')}
                </Button>
              )}
            </div>
            {!editing ? (
              <p className="text-xs text-muted-foreground">{t('invitations.verifyHint')}</p>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {detail.status === 'verified' && !editing ? (
        <>
          <Card>
            <CardContent className="flex flex-col gap-3 p-4 text-sm sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 break-words">
                <p>{detail.organiser}</p>
                <p className="text-muted-foreground">
                  {[detail.contactPerson, detail.contactPhone, detail.contactEmail]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                {detail.rsvpBy ? (
                  <p>{t('invitations.replyBy', { date: day(detail.rsvpBy) })}</p>
                ) : null}
                {detail.remarks ? <p className="whitespace-pre-line">{detail.remarks}</p> : null}
              </div>
              <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
                {t('invitations.correct')}
              </Button>
            </CardContent>
          </Card>
          {detail.programmes.map((programme) => (
            <ProgrammeActions
              key={programme.id}
              invitation={detail}
              programme={programme}
              busy={busy}
              act={act}
            />
          ))}
        </>
      ) : null}
    </div>
  );
}
