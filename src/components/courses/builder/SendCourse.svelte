<script lang="ts">
  /* Sending a course for review (issue #11). The draft becomes a post like any other suggestion (courseDraft.ts):
     without a GitHub account it goes through the gateway, privately to the maintainers, and with one it's posted on
     GitHub, copied first when it's too long to carry in a link. The bot then checks it against the registry, tags the
     course's makers, and once a maintainer approves it, opens the pull request that puts it on the site.

     Only what changed is sent (send.ts), so a big course may go in parts: this says so, and the rest stays in the
     draft for next time. */
  import { tick } from 'svelte';
  import * as Dialog from '../../ui/dialog';
  import { Button } from '../../ui/button';
  import { Input } from '../../ui/input';
  import { Textarea } from '../../ui/textarea';
  import { NativeSelect } from '../../ui/native-select';
  import { Checkbox } from '../../ui/checkbox';
  import { copyText } from '../../ui/copy-button/copy';
  import { contributionPost, isContributionProduction } from '../../../lib/contribute';
  import { COURSE_CHANGES, makeCourseDraft } from '../../../lib/courseDraft';
  import type { CourseFile } from '../../../lib/papers/courseRules';
  import { draftId, type Draft } from './draft.svelte';
  import { outgoing } from './send';

  let { open = $bindable(false), draft, base, subjectTitle, onsent }: {
    open?: boolean;
    draft: Draft;
    /** the live course it changes, or the one it copies */
    base?: CourseFile;
    subjectTitle: string;
    onsent: () => void;
  } = $props();

  type Gateway = typeof import('../../../lib/gateway');
  // the Subject answer in every post, in the bot's words (SUBJECTS in contribute.py), not the page's own title
  const POST_SUBJECT: Record<string, string> = { physics: 'Physics', chemistry: 'Chemistry', biology: 'Biology', maths: 'Maths' };
  const out = $derived(outgoing(draft, base));
  const editing = $derived(!!draft.base);
  const nothing = $derived(editing && out.changes === 0 && !out.removed.length && !out.other);

  let credit = $state('The name below');
  let name = $state('');
  let details = $state('');
  let checks = $state(false);
  let error = $state('');
  let stage = $state<'write' | 'way' | 'done'>('write');
  let post = $state<ReturnType<typeof contributionPost> | null>(null);
  let fields: Record<string, string> = {};
  let note = $state('');
  let copied = $state(false);
  let sending = $state(false);

  let gateway = $state<Gateway | null>(null);
  let person: ReturnType<Gateway['personCheck']> | null = null;
  let personBox = $state<HTMLElement | null>(null);
  const receipts = new Map<string, string>();
  const live = typeof location !== 'undefined' && isContributionProduction(location.origin);
  const direct = $derived(!!gateway && live && credit !== 'My GitHub username');

  $effect(() => {
    if (!open) return;
    name ||= draft.you?.name ?? '';
    stage = 'write'; error = ''; note = ''; copied = false;
    if (!gateway && live) import('../../../lib/gateway').then(async (g) => { if (await g.gatewayOpen()) gateway = g; }).catch(() => {});
    return () => { person?.remove(); person = null; };
  });

  const summary = $derived.by(() => {
    if (nothing) return "Nothing to send: it's the same as the live course.";
    const parts = [];
    if (out.changes) parts.push(out.sent < out.changes ? `${out.sent} of the ${out.changes} new or changed lessons` : `${out.changes} new or changed lesson${out.changes === 1 ? '' : 's'}`);
    if (out.removed.length) parts.push(`${out.removed.length} lesson${out.removed.length === 1 ? '' : 's'} taken out`);
    if (!parts.length) parts.push(editing ? 'the new titles and order' : 'the course');
    return `This sends ${parts.join(', and ')}.`;
  });

  async function next() {
    error = '';
    fields = {
      subject: POST_SUBJECT[draft.subject] ?? subjectTitle, unit: draft.unit, course: draftId(draft), change: editing ? COURSE_CHANGES[1] : COURSE_CHANGES[0],
      outline: out.outline, details, checks: checks ? 'yes' : '', credit, name: credit === 'The name below' ? name : '',
    };
    try {
      post = contributionPost('course', makeCourseDraft(fields));
    } catch (e) { error = e instanceof Error ? e.message : 'Check your answers.'; return; }
    stage = 'way';
    note = direct ? "It goes privately to the maintainers. If it's right, they post it publicly on GitHub with the name you chose, or no name. To stop spam, Cloudflare checks that you're a person."
      : !live ? "This is a test copy of the site, so nothing can be sent from here. You can still copy the post."
      : post.long ? "It's too long to carry over to GitHub for you. Copy it first, then paste it into the big box there."
      : 'GitHub opens with all of this already written: sign in if it asks, then press the green Create button.';
    if (!direct) return;
    await tick();   // the person check draws into its box, which is only there now
    if (personBox && gateway) person = gateway.personCheck(personBox, () => (note = 'Tick the box below and it will send.'));
  }

  async function send() {
    if (!gateway || !person || !post) return;
    sending = true;
    if (!receipts.has(post.body)) receipts.set(post.body, crypto.randomUUID());
    let reply: Awaited<ReturnType<Gateway['sendSuggestion']>>;
    try {
      reply = await gateway.sendSuggestion({ kind: 'course', receipt: receipts.get(post.body)!, fields, questions: [] }, await person.token());
    } catch (e) { reply = { ok: false, again: true, message: e instanceof Error ? e.message : "It didn't send. Try again." }; }
    sending = false;
    if (reply.ok) { finish(); return; }
    note = reply.message;
    if (!reply.again) { person?.remove(); person = null; gateway = null; }
  }
  async function copy() {
    if (!post) return;
    copied = await copyText(post.body);
    note = copied && !live ? 'Copied. This test copy of the site can\'t post it: paste it somewhere to look at it.'
      : copied ? 'Copied. Now continue to GitHub, paste it into the big box, then press the green Create button.' : "Your browser didn't let us copy it. Save the draft to a file and ask a maintainer for help.";
  }
  function finish() {
    person?.remove(); person = null;
    stage = 'done';
    onsent();
  }
</script>

<Dialog.Root bind:open>
  <Dialog.Content size="md" label="Send for review">
    <Dialog.Header>
      <Dialog.Title eyebrow={`${draft.unit} · ${draft.title || 'Untitled course'}`}>Send for review</Dialog.Title>
    </Dialog.Header>
    <Dialog.Body class="sc">
      {#if stage === 'write'}
        <p class="sc-sum">{summary}</p>
        {#if out.sent < out.changes}
          <p class="sc-hint">That's as much as fits in one go. The rest stays in your draft: send it once these are on the site.</p>
        {/if}
        {#if out.removed.length}
          <p class="sc-hint">Taken out: {out.removed.map((t) => `“${t}”`).join(', ')}. Students who had done them lose the tick.</p>
        {/if}
        {#if !nothing}
          <label class="sc-f"><span>{editing ? 'What did you change, and why?' : 'Anything the maintainers should know? (optional)'}</span>
            <Textarea bind:value={details} rows={3} placeholder={editing ? 'e.g. Fixed the answer to the indices quiz, and added a lesson on surds.' : ''} />
          </label>
          <label class="sc-f"><span>Credit</span>
            <NativeSelect bind:value={credit}>
              <option value="The name below">My name</option>
              <option value="Don't credit me">Don't credit me</option>
              <option value="My GitHub username">My GitHub username (post it on GitHub)</option>
            </NativeSelect>
          </label>
          {#if credit === 'The name below'}
            <label class="sc-f"><span>Name to show</span><Input bind:value={name} maxlength={40} /></label>
          {/if}
          <Checkbox bind:checked={checks}>I wrote this myself. Videos and notes in it are linked to the people who made them, not copied.</Checkbox>
          {#if error}<p class="sc-err" role="alert">{error}</p>{/if}
        {/if}
      {:else if stage === 'way'}
        <p class="sc-sum">{direct ? 'Ready to send.' : 'Ready to post on GitHub.'}</p>
        <p class="sc-hint" role="status">{note}</p>
        {#if direct}<div bind:this={personBox} class="sc-person"></div>{/if}
      {:else}
        <p class="sc-sum">{direct ? 'Sent. Thank you!' : 'Posted on GitHub?'}</p>
        <p class="sc-hint">A maintainer reads it{editing ? ", and the course's makers are asked what they think" : ''}. If it's right, it goes on the site with one of the next updates. Your draft stays here: once it's live, open the course again to keep working on it.</p>
      {/if}
    </Dialog.Body>
    <Dialog.Footer>
      {#if stage === 'write'}
        <Button onclick={() => (open = false)}>Not yet</Button>
        <Button variant="primary" disabled={nothing} onclick={next}>Next</Button>
      {:else if stage === 'way'}
        <Button onclick={() => { person?.remove(); person = null; stage = 'write'; }}>Back</Button>
        {#if direct}
          <Button variant="primary" disabled={sending} onclick={send}>{sending ? 'Sending…' : 'Send'}</Button>
        {:else if post}
          {#if post.long || !live}<Button variant={copied ? 'default' : 'primary'} onclick={copy}>Copy it</Button>{/if}
          {#if live && (!post.long || copied)}
            <Button variant="primary" href={post.url} target="_blank" rel="noopener" onclick={finish}>Continue to GitHub</Button>
          {/if}
        {/if}
      {:else}
        <Button variant="primary" onclick={() => (open = false)}>Done</Button>
      {/if}
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>

<style>
  :global(.sc){display:flex;flex-direction:column;gap:12px}
  .sc-sum{margin:0;font-size:15px;font-weight:600}
  .sc-hint{margin:0;font-size:13.5px;line-height:1.5;color:var(--muted)}
  .sc-f{display:flex;flex-direction:column;gap:6px}
  .sc-f>span{font-size:13px;font-weight:600}
  .sc-err{margin:0;font-size:13.5px;color:var(--bad)}
  .sc-person:empty{display:none}
</style>
