<template>
  <div class="device-wrapper">
    <div :class="['device-frame', mode]">
      <div v-if="!stream" class="no-stream">
        <div class="no-stream-icon">
          <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2">
            <polygon points="5 3 19 12 5 21 5 3" />
          </svg>
        </div>
        <p class="no-stream-text">选择一个直播间开始播放</p>
      </div>

      <template v-else>
        <video
          ref="videoRef"
          class="video-player"
          playsinline
          @error="onVideoError"
          @play="onPlay"
        ></video>

        <div v-if="mode === 'iphone'" class="dynamic-island"></div>
        <div v-if="mode === 'ipad'" class="dynamic-island dynamic-island--ipad"></div>

        <div class="stream-overlay">
          <div class="live-badge">LIVE</div>
          <div class="stream-title">{{ title }}</div>
        </div>

        <DanmakuPanel v-if="stream && danmakuEnabled" :messages="danmakuMessages" ref="danmakuPanelRef" />

        <div class="player-controls">
          <button class="ctrl-btn" @click="toggleMute" :title="isMuted ? '取消静音' : '静音'">
            <svg v-if="isMuted" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>
              <line x1="23" y1="9" x2="17" y2="15"/>
              <line x1="17" y1="9" x2="23" y2="15"/>
            </svg>
            <svg v-else width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>
              <path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>
              <path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>
            </svg>
          </button>
          <button class="ctrl-btn" @click="toggleDanmaku" :title="danmakuEnabled ? '关闭弹幕' : '开启弹幕'">
            <svg v-if="danmakuEnabled" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
            </svg>
            <svg v-else width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
              <line x1="9" y1="9" x2="15" y2="15"/>
              <line x1="15" y1="9" x2="9" y2="15"/>
            </svg>
          </button>
          <button class="ctrl-btn" @click="toggleFullscreen" title="全屏">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="15 3 21 3 21 9"/>
              <polyline points="9 21 3 21 3 15"/>
              <line x1="21" y1="3" x2="14" y2="10"/>
              <line x1="3" y1="21" x2="10" y2="14"/>
            </svg>
          </button>
        </div>

        <div v-if="errorMsg" class="error-overlay">
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#fe2c55" stroke-width="2">
            <circle cx="12" cy="12" r="10" />
            <line x1="15" y1="9" x2="9" y2="15" />
            <line x1="9" y1="9" x2="15" y2="15" />
          </svg>
          <p>{{ errorMsg }}</p>
          <button class="retry-btn" @click="initPlayer">重试</button>
        </div>
      </template>
    </div>

    <div class="device-label">
      {{ mode === 'iphone' ? 'iPhone 16 Pro' : 'iPad Pro 11" (M4)' }}
    </div>
  </div>
</template>

<script setup>
import { ref, watch, nextTick, onBeforeUnmount, onMounted } from 'vue'
import Hls from 'hls.js'
import flvjs from 'flv.js'
import DanmakuPanel from './DanmakuPanel.vue'

const props = defineProps({
  mode: { type: String, default: 'iphone' },
  stream: { type: Object, default: null },
  title: { type: String, default: '' },
})

const emit = defineEmits(['play'])

const videoRef = ref(null)
const errorMsg = ref('')
const isMuted = ref(false)
const danmakuEnabled = ref(true)
const danmakuMessages = ref([])
const danmakuPanelRef = ref(null)

let hlsInstance = null
let flvPlayer = null

onBeforeUnmount(() => {
  destroyPlayer()
})

watch(() => props.stream, (newStream, oldStream) => {
  if (newStream) {
    if (!oldStream || newStream.streamUrl !== oldStream.streamUrl) {
      nextTick(() => initPlayer())
    }
  } else {
    destroyPlayer()
  }
}, { immediate: true, deep: true })

watch(() => props.mode, () => {
  if (props.stream) {
    setTimeout(() => initPlayer(), 100)
  }
})

function destroyPlayer() {
  errorMsg.value = ''
  if (hlsInstance) {
    hlsInstance.destroy()
    hlsInstance = null
  }
  if (flvPlayer) {
    flvPlayer.unload()
    flvPlayer.detachMediaElement()
    flvPlayer.destroy()
    flvPlayer = null
  }
  if (videoRef.value) {
    videoRef.value.src = ''
    videoRef.value.load()
  }
}

function initPlayer() {
  destroyPlayer()
  if (!props.stream || !videoRef.value) return

  const { streamUrl, streamType } = props.stream
  if (!streamUrl) {
    errorMsg.value = '无可用的直播流地址'
    return
  }

  try {
    if (streamType === 'hls') {
      playHls(streamUrl)
    } else if (streamType === 'flv') {
      playFlv(streamUrl)
    } else {
      videoRef.value.src = streamUrl
      videoRef.value.play().catch(() => {})
    }
  } catch (e) {
    errorMsg.value = '播放器初始化失败: ' + e.message
  }
}

function playHls(url) {
  if (Hls.isSupported()) {
    hlsInstance = new Hls({
      enableWorker: false,
      lowLatencyMode: true,
    })
    hlsInstance.loadSource(url)
    hlsInstance.attachMedia(videoRef.value)
    hlsInstance.on(Hls.Events.MANIFEST_PARSED, () => {
      videoRef.value.play().catch(() => {})
    })
    hlsInstance.on(Hls.Events.ERROR, (event, data) => {
      if (data.fatal) {
        errorMsg.value = `HLS 加载失败 (${data.details})，直播可能已结束`
      }
    })
  } else if (videoRef.value.canPlayType('application/vnd.apple.mpegurl')) {
    videoRef.value.src = url
    videoRef.value.play().catch(() => {})
  } else {
    errorMsg.value = '当前浏览器不支持 HLS 播放'
  }
}

function playFlv(url) {
  if (!flvjs.isSupported()) {
    errorMsg.value = '当前浏览器不支持 FLV 播放'
    return
  }
  flvPlayer = flvjs.createPlayer({
    type: 'flv',
    isLive: true,
    url: url,
    cors: true,
  }, {
    enableWorker: false,
    enableStashBuffer: true,
    stashInitialSize: 384,
    lazyLoad: false,
  })
  flvPlayer.on(flvjs.Events.ERROR, (errType, errDetail, errInfo) => {
    errorMsg.value = `FLV 加载失败 (${errType}/${errDetail})，直播可能已结束`
  })
  flvPlayer.attachMediaElement(videoRef.value)
  flvPlayer.load()
  videoRef.value.addEventListener('canplay', () => {
    videoRef.value.play().catch(() => {})
  }, { once: true })
}

function onVideoError() {
  if (props.stream && !errorMsg.value) {
    errorMsg.value = '视频加载失败'
  }
}

function onPlay() {
  emit('play', props.stream)
}

function addDanmakuMessage(message) {
  danmakuMessages.value.push(message)
}

function clearDanmaku() {
  danmakuMessages.value = []
  if (danmakuPanelRef.value) {
    danmakuPanelRef.value.clearMessages()
  }
}

defineExpose({
  addDanmakuMessage,
  clearDanmaku
})

function toggleMute() {
  if (!videoRef.value) return
  videoRef.value.muted = !videoRef.value.muted
  isMuted.value = videoRef.value.muted
}

function toggleDanmaku() {
  danmakuEnabled.value = !danmakuEnabled.value
  if (!danmakuEnabled.value) {
    clearDanmaku()
  }
}

function toggleFullscreen() {
  const container = videoRef.value?.closest('.device-frame')
  if (!container) return
  if (!document.fullscreenElement) {
    container.requestFullscreen().catch(() => {})
  } else {
    document.exitFullscreen().catch(() => {})
  }
}
</script>

<style scoped>
.device-wrapper {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  flex-shrink: 0;
  width: 100%;
}

.device-frame {
  position: relative;
  background: #000;
  overflow: hidden;
  transition: all 0.4s cubic-bezier(0.4, 0, 0.2, 1);
  border: 3px solid #2a2a2e;
  box-shadow:
    0 0 0 1px #1a1a1e,
    0 0 0 4px #3a3a40,
    0 20px 60px rgba(0, 0, 0, 0.6),
    inset 0 0 2px rgba(255, 255, 255, 0.05);
  margin: 0 auto;
}

.device-frame.iphone {
  width: 314px;
  height: 632px;
  border-radius: 50px;
}

.device-frame.ipad {
  width: 1000px;
  height: 710px;
  border-radius: 36px;
}

@media (max-width: 1200px) {
  .device-frame.ipad {
    width: 800px;
    height: 568px;
  }
}

@media (max-width: 1024px) {
  .device-wrapper {
    gap: 12px;
  }

  .device-frame.iphone {
    width: 280px;
    height: 560px;
  }

  .device-frame.ipad {
    width: 100%;
    max-width: 700px;
    height: auto;
    aspect-ratio: 16/10;
  }
}

@media (max-width: 768px) {
  .device-wrapper {
    gap: 10px;
  }

  .device-frame.iphone {
    width: 240px;
    height: 480px;
    border-width: 2px;
  }

  .device-frame.ipad {
    max-width: 100%;
    border-width: 2px;
  }
}

@media (max-width: 480px) {
  .device-frame.iphone {
    width: 100%;
    max-width: 320px;
    height: auto;
    aspect-ratio: 9/19.5;
  }

  .device-frame.ipad {
    aspect-ratio: 16/10;
  }
}

.video-player {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  z-index: 0;
}

.ipad .video-player {
  object-fit: contain;
}

.dynamic-island {
  position: absolute;
  width: 92px;
  height: 28px;
  background: #000;
  border-radius: 20px;
  top: 10px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 30;
}

.dynamic-island--ipad {
  width: 72px;
  height: 22px;
  border-radius: 14px;
  top: 5px;
}

@media (max-width: 768px) {
  .dynamic-island {
    width: 72px;
    height: 22px;
    top: 8px;
  }

  .dynamic-island--ipad {
    width: 56px;
    height: 18px;
    top: 4px;
  }
}

.no-stream {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 20px;
  background: linear-gradient(135deg, #1a1a2e 0%, #0f0f1a 100%);
  z-index: 0;
}

.no-stream-icon {
  width: 100px;
  height: 100px;
  border-radius: 50%;
  background: rgba(254, 44, 85, 0.1);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--accent);
  animation: pulse 2s ease-in-out infinite;
}

@keyframes pulse {
  0%, 100% { transform: scale(1); opacity: 0.8; }
  50% { transform: scale(1.05); opacity: 1; }
}

.no-stream-text {
  font-size: 14px;
  color: var(--text-secondary);
}

@media (max-width: 768px) {
  .no-stream-text {
    font-size: 12px;
  }
}

.stream-overlay {
  position: absolute;
  top: 48px;
  left: 12px;
  display: flex;
  align-items: center;
  gap: 8px;
  z-index: 20;
  pointer-events: none;
}

.ipad .stream-overlay {
  top: 36px;
}

@media (max-width: 768px) {
  .stream-overlay {
    top: 36px;
    left: 10px;
  }

  .ipad .stream-overlay {
    top: 28px;
  }
}

.live-badge {
  background: var(--accent);
  color: #fff;
  font-size: 11px;
  font-weight: 700;
  padding: 3px 8px;
  border-radius: 4px;
  letter-spacing: 0.5px;
  animation: livePulse 2s ease-in-out infinite;
}

@keyframes livePulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.7; }
}

.stream-title {
  font-size: 12px;
  color: #fff;
  text-shadow: 0 1px 4px rgba(0,0,0,0.8);
  max-width: 200px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

@media (max-width: 768px) {
  .stream-title {
    font-size: 10px;
    max-width: 150px;
  }
}

.error-overlay {
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.85);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  z-index: 40;
}

.error-overlay p {
  font-size: 13px;
  color: var(--text-secondary);
  text-align: center;
  padding: 0 20px;
}

.retry-btn {
  padding: 8px 24px;
  border: none;
  border-radius: 8px;
  background: var(--accent);
  color: #fff;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: background 0.2s;
}

.retry-btn:hover {
  background: var(--accent-hover);
}

.device-label {
  font-size: 13px;
  color: var(--text-secondary);
  font-weight: 500;
}

@media (max-width: 768px) {
  .device-label {
    font-size: 11px;
  }
}

.player-controls {
  position: absolute;
  bottom: 16px;
  left: 0;
  right: 0;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  padding: 0 12px;
  z-index: 25;
}

.ipad .player-controls {
  bottom: 10px;
}

@media (max-width: 768px) {
  .player-controls {
    bottom: 12px;
    padding: 0 10px;
  }

  .ipad .player-controls {
    bottom: 8px;
  }
}

.ctrl-btn {
  width: 36px;
  height: 36px;
  border: none;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.15);
  color: #fff;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: background 0.2s;
  backdrop-filter: blur(4px);
}

.ctrl-btn:hover {
  background: rgba(255, 255, 255, 0.3);
}

@media (max-width: 768px) {
  .ctrl-btn {
    width: 32px;
    height: 32px;
  }

  .ctrl-btn svg {
    width: 18px;
    height: 18px;
  }
}
</style>
