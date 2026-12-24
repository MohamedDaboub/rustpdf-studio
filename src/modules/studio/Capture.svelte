<script lang="ts">
  import { onDestroy } from 'svelte';
  import { exportResult } from './export';
  import { Camera, Video, Mic, Monitor, Download, Square, Circle } from 'lucide-svelte';
  const modes = [
    {
      label: 'Photo',
      icon: Camera,
      description: 'La caméra affiche un aperçu sans son. Cliquez ensuite sur « Prendre la photo ».',
    },
    { label: 'Caméra', icon: Video, description: 'La vidéo utilise uniquement la caméra, sans son.' },
    { label: 'Micro', icon: Mic, description: 'Le dictaphone utilise uniquement le microphone.' },
    {
      label: 'Écran',
      icon: Monitor,
      description:
        'Choisissez l’écran ou la fenêtre à enregistrer, sans son. Évitez les informations confidentielles.',
    },
  ];
  let mode = $state(0);
  let source = $state.raw<MediaStream>();
  let recorder: MediaRecorder | undefined;
  let result = $state.raw<Blob>();
  let url = $state('');
  let live: HTMLVideoElement;
  let waiting = $state(false);
  let message = $state('');
  let seconds = $state(0);
  let recording = $state(false);
  let timer: ReturnType<typeof setInterval> | undefined;
  let disposed = false;
  const filename = $derived(mode === 0 ? 'photo.png' : 'capture.webm');
  function stopTracks() {
    clearInterval(timer);
    source?.getTracks().forEach((t) => t.stop());
    source = undefined;
    if (live) live.srcObject = null;
  }
  function discard() {
    if (url) URL.revokeObjectURL(url);
    result = undefined;
    url = '';
    message = '';
    seconds = 0;
  }
  function finish(blob: Blob | null) {
    if (disposed) return;
    if (!blob?.size) {
      message = 'La capture est vide.';
      return;
    }
    result = blob;
    url = URL.createObjectURL(blob);
  }
  function stop() {
    if (recorder && recorder.state !== 'inactive') recorder.stop();
    stopTracks();
  }
  onDestroy(() => {
    disposed = true;
    stop();
    discard();
  });
  async function start() {
    if (waiting || recording || source || result) return;
    waiting = true;
    message = '';
    seconds = 0;
    try {
      if (
        mode !== 0 &&
        (typeof MediaRecorder === 'undefined' ||
          !MediaRecorder.isTypeSupported(mode === 2 ? 'audio/webm' : 'video/webm'))
      )
        throw Error('Enregistrement WebM indisponible sur ce système.');
      if (!navigator.mediaDevices || (mode === 3 && !navigator.mediaDevices.getDisplayMedia))
        throw Error('Cette capture est indisponible sur ce système.');
      const stream =
        mode === 3
          ? await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false })
          : await navigator.mediaDevices.getUserMedia({ video: mode !== 2, audio: mode === 2 });
      if (disposed) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      source = stream;
      stream.getTracks().forEach(
        (t) =>
          (t.onended = () => {
            if (source === stream) stop();
          }),
      );
      if (mode !== 2) {
        live.srcObject = stream;
        await live.play();
        if (disposed || source !== stream) return;
      }
      if (mode !== 0) {
        const mime = mode === 2 ? 'audio/webm' : 'video/webm';
        const rec = new MediaRecorder(stream, { mimeType: mime });
        recorder = rec;
        const parts: Blob[] = [];
        let total = 0;
        rec.ondataavailable = ({ data }) => {
          if (disposed || !data.size) return;
          parts.push(data);
          total += data.size;
          if (total >= 120e6) stop();
        };
        rec.onerror = () => {
          message = 'Enregistrement interrompu.';
          stop();
        };
        rec.onstop = () => {
          recording = false;
          recorder = undefined;
          stopTracks();
          finish(new Blob(parts, { type: mime }));
        };
        rec.start(500);
        recording = true;
      }
      const started = Date.now();
      timer = setInterval(() => {
        seconds = Math.floor((Date.now() - started) / 1000);
        if (seconds >= 300) stop();
      }, 500);
    } catch (e) {
      stopTracks();
      message =
        e instanceof DOMException
          ? 'Accès annulé ou périphérique indisponible. Vérifiez les autorisations du système.'
          : e instanceof Error
            ? e.message
            : String(e);
    } finally {
      waiting = false;
    }
  }
  function shoot() {
    if (!source || waiting || !live.videoWidth) return;
    const c = document.createElement('canvas');
    c.width = live.videoWidth;
    c.height = live.videoHeight;
    c.getContext('2d')!.drawImage(live, 0, 0);
    waiting = true;
    stopTracks();
    c.toBlob((blob) => {
      finish(blob);
      waiting = false;
    });
  }
  async function save() {
    if (!result) return;
    try {
      if (await exportResult(result, filename)) message = 'Fichier enregistré.';
    } catch (e) {
      message = e instanceof Error ? e.message : String(e);
    }
  }
</script>

<div class="panel capture">
  <div class="row">
    {#each modes as item, i}
      {@const Icon = item.icon}
      <button
        class="btn"
        class:btn-primary={i === mode}
        class:btn-secondary={i !== mode}
        disabled={waiting || !!source || recording || !!result}
        aria-pressed={i === mode}
        onclick={() => {
          mode = i;
          message = '';
        }}
      >
        <Icon size={16} />{item.label}
      </button>
    {/each}
  </div>
  <p>{modes[mode].description} {mode === 0 ? '' : 'L’enregistrement commence dès votre autorisation.'}</p>
  <p>
    La session s’arrête après 5 minutes ou environ 120 Mo. Enregistrez le résultat avant de quitter cet
    atelier.
  </p>
  <video aria-label="Aperçu en direct" muted playsinline hidden={!source || mode === 2} bind:this={live}
  ></video>
  {#if url}
    {#if mode === 0}
      <img src={url} alt="Prise de vue" />
    {:else if mode === 2}
      <audio controls src={url}></audio>
    {:else}
      <video controls muted src={url}></video>
    {/if}
  {/if}
  <div class="row">
    {#if result}
      <button class="btn btn-primary" onclick={save}><Download size={15} />Enregistrer</button>
      <button class="btn btn-secondary" onclick={discard}>Effacer et recommencer</button>
    {:else if source || recording}
      {#if mode === 0}<button class="btn btn-primary" disabled={waiting} onclick={shoot}>
          <Camera size={16} />Prendre la photo
        </button>{/if}
      <button class="btn btn-secondary" onclick={stop}>
        <Square size={14} />{mode === 0 ? 'Fermer la caméra' : 'Arrêter'}
      </button>
      <span>
        <Circle size={12} fill="currentColor" />{recording ? 'Enregistrement' : 'Aperçu'} · {seconds} s
      </span>
    {:else}
      <button class="btn btn-primary" disabled={waiting} onclick={start}>
        {waiting ? 'En attente…' : mode === 0 ? 'Ouvrir la caméra' : 'Démarrer l’enregistrement'}
      </button>
    {/if}
  </div>
  {#if message}<p role="status">{message}</p>{/if}
</div>

<style>
  .capture {
    padding: 24px;
    margin-top: 24px;
  }
  .row,
  span {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
  }
  p {
    margin: 16px 0;
    color: var(--text-secondary);
  }
  img,
  video,
  audio {
    max-width: 100%;
    max-height: 46vh;
    margin: 12px auto;
  }
  span {
    color: var(--danger);
    font-variant-numeric: tabular-nums;
  }
</style>
