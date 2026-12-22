<script lang="ts">
  /* Instructions that make a Claude or ChatGPT Project, or a Gemini Gem, tutor the way Kernel does: the kind of help
     the student picks, marking only from the mark scheme, Edexcel's wording. Copied once, then every chat there follows
     them. "About me" goes in only if they tick it: it would be leaving for another company's app. */
  import { Button } from '../ui/button';
  import { Textarea } from '../ui/textarea';
  import { NativeSelect } from '../ui/native-select';
  import { HELP, initKernel, kernel, type Help } from '../../lib/kernel/store.svelte';
  import { copyText } from '../../lib/kernel/handoff';
  import { tutorPrompt } from '../../lib/kernel/ownAi';
  import { Checkbox } from '../ui/checkbox';

  initKernel();   // reads their saved choices; does nothing if Kernel has already
  let help = $state<Help>(kernel.help);
  let withMe = $state(false);
  let msg = $state('');
  let hand = $state(false);
  const me = $derived(!!(kernel.me.units.length || kernel.me.exam || kernel.me.target || kernel.me.note.trim()));
  const text = $derived(tutorPrompt(help, withMe && me ? kernel.me : undefined));
  async function copy() {
    hand = !(await copyText(text));
    msg = hand ? 'Your browser didn’t let the site copy. Select the text below and copy it.' : 'Copied. Paste it where your app keeps instructions (see below).';
  }
</script>

<div class="own-tutor">
  <p>Copy these instructions once, and every chat there will help you the way you choose and mark only from the mark scheme.</p>
  <label class="kx-field"><span>Help</span>
    <NativeSelect bind:value={help}>{#each HELP as h (h.id)}<option value={h.id}>{h.label}</option>{/each}</NativeSelect></label>
  {#if me}<Checkbox bind:checked={withMe}>Include my “About me” from Kernel</Checkbox>{/if}
  <div class="kx-cc-row"><Button size="sm" onclick={copy}>Copy the instructions</Button></div>
  <p class="own-msg" role="status">{msg}</p>
  {#if hand}<Textarea size="sm" mono class="kx-cc-text" readonly rows={5} aria-label="The instructions, to copy by hand" onfocus={(e) => e.currentTarget.select()} value={text} />{/if}
  <ul>
    <li><b>Claude, ChatGPT:</b> make a Project and paste them into its instructions. You can add study packs to its files.</li>
    <li><b>Gemini:</b> make a Gem and paste them into its instructions.</li>
    <li><b>Or</b> paste them as the first message of any chat.</li>
  </ul>
</div>
