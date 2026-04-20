<template>
  <div class="app-layout">
    <div class="sidebar-toggle" @click="toggleSidebar" v-if="isMobile">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <line x1="3" y1="12" x2="21" y2="12"/>
        <line x1="3" y1="6" x2="21" y2="6"/>
        <line x1="3" y1="18" x2="21" y2="18"/>
      </svg>
    </div>
    <div class="overlay" @click="toggleSidebar" v-if="isMobile && sidebarOpen"></div>

    <aside :class="['sidebar', { open: sidebarOpen }]">
      <PlayList
        :items="playlist"
        :activeIndex="activeIndex"
        :loading="loading"
        @add="handleAdd"
        @select="handleSelect"
        @remove="handleRemove"
      />
    </aside>

    <main class="player-area">
      <div class="player-header">
        <h1 class="logo">直播播放器</h1>
        <div class="device-switcher">
          <button
            :class="['device-btn', { active: deviceMode === 'iphone' }]"
            @click="deviceMode = 'iphone'"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <rect x="5" y="2" width="14" height="20" rx="3" />
              <line x1="12" y1="18" x2="12" y2="18.01" stroke-linecap="round" />
            </svg>
            iPhone
          </button>
          <button
            :class="['device-btn', { active: deviceMode === 'ipad' }]"
            @click="deviceMode = 'ipad'"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <rect x="3" y="3" width="18" height="18" rx="3" />
              <line x1="12" y1="18" x2="12" y2="18.01" stroke-linecap="round" />
            </svg>
            iPad
          </button>
        </div>
      </div>

      <DevicePlayer
        ref="devicePlayerRef"
        :mode="deviceMode"
        :stream="currentStream"
        :title="currentTitle"
        @play="handlePlay"
      />
    </main>
  </div>
</template>

<script setup>
import { ref, computed, nextTick, onBeforeUnmount, onMounted } from 'vue'
import PlayList from './components/PlayList.vue'
import DevicePlayer from './components/DevicePlayer.vue'
import { extractStream } from './api.js'
import { DyCast } from './dycast/dycast'

const playlist = ref([])
const activeIndex = ref(-1)
const loading = ref(false)
const deviceMode = ref('iphone')
const devicePlayerRef = ref(null)
const sidebarOpen = ref(false)
const isMobile = ref(false)

let dyCast = null

const currentStream = computed(() => {
  if (activeIndex.value < 0 || activeIndex.value >= playlist.value.length) return null
  return playlist.value[activeIndex.value]
})

const currentTitle = computed(() => {
  return currentStream.value?.title || '未选择直播'
})

function checkMobile() {
  isMobile.value = window.innerWidth <= 1024
}

function toggleSidebar() {
  sidebarOpen.value = !sidebarOpen.value
}

onMounted(() => {
  checkMobile()
  window.addEventListener('resize', checkMobile)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', checkMobile)
  if (dyCast) {
    dyCast.close()
    dyCast = null
  }
})

async function handleAdd(url) {
  loading.value = true
  try {
    const res = await extractStream(url)
    if (!res.success) {
      alert(res.message || '提取失败')
      return
    }
    const hlsList = res.hls || []
    const flvList = res.flv || []

    const allStreams = flvList.map((item, idx) => ({
      title: `${res.title || url}${flvList.length > 1 ? ` (FLV ${idx + 1})` : ''}`,
      url: url,
      hls: hlsList,
      flv: flvList,
      streamUrl: '',
      rawStreamUrl: item.url,
      streamType: 'flv',
      quality: item.quality || '未知',
      isReady: false,
    }))

    if (allStreams.length === 0) {
      allStreams.push({
        title: res.title || url,
        url: url,
        hls: hlsList,
        flv: flvList,
        streamUrl: '',
        rawStreamUrl: '',
        streamType: 'hls',
        quality: '未知',
        isReady: false,
      })
    }

    playlist.value = allStreams
  } catch (e) {
    alert('请求失败: ' + (e.message || e))
  } finally {
    loading.value = false
  }
}

function handleSelect(index) {
  const item = playlist.value[index]

  // 如果该项还没有准备好播放，先将代理地址写入并进行响应式更新
  if (!item.isReady && item.rawStreamUrl) {
    // 如果当前已经选中该项，先切换到其他状态再切回来，触发 watch
    const needReset = activeIndex.value === index
    if (needReset) {
      activeIndex.value = -1
    }

    playlist.value[index] = {
      ...item,
      streamUrl: `/api/proxy?url=${encodeURIComponent(item.rawStreamUrl)}`,
      isReady: true,
    }

    // 用 nextTick 确保响应式更新完成后再设置索引
    nextTick(() => {
      activeIndex.value = index
    })
  } else {
    // 如果已经准备好，直接切换
    activeIndex.value = index
  }
}

function handleRemove(index) {
  playlist.value.splice(index, 1)
  if (activeIndex.value >= playlist.value.length) {
    activeIndex.value = playlist.value.length - 1
  }
}

async function handlePlay(stream) {
  if (!stream || !stream.url) return
  
  // 提取房间号
  const roomNum = stream.url
  if (!roomNum) {
    console.warn('无法提取房间号:', stream.url)
    return
  }
  
  console.log('开始连接弹幕，房间号:', roomNum)
  
  // 关闭之前的连接
  if (dyCast) {
    dyCast.close()
    dyCast = null
  }
  
  // 清空之前的弹幕
  if (devicePlayerRef.value) {
    devicePlayerRef.value.clearDanmaku()
  }
  
  // 创建新的弹幕连接
  try {
    dyCast = new DyCast(roomNum)
    
    // 监听消息
    dyCast.on('message', (messages) => {
      if (devicePlayerRef.value) {
        messages.forEach(msg => {
          devicePlayerRef.value.addDanmakuMessage(msg)
        })
      }
    })
    
    // 监听打开事件
    dyCast.on('open', (ev, info) => {
      console.log('弹幕连接成功:', roomNum, info)
    })
    
    // 监听错误事件
    dyCast.on('error', (err) => {
      console.error('弹幕连接错误:', err)
    })
    
    // 连接
    await dyCast.connect()
  } catch (error) {
    console.error('弹幕连接失败:', error)
  }
}
</script>

<style scoped>
.app-layout {
  display: flex;
  height: 100%;
  gap: 0;
  position: relative;
}

.sidebar-toggle {
  position: fixed;
  top: 16px;
  left: 16px;
  width: 40px;
  height: 40px;
  border: none;
  border-radius: 10px;
  background: var(--bg-card);
  color: var(--text-primary);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 200;
  box-shadow: var(--shadow);
  transition: all 0.2s;
}

.sidebar-toggle:hover {
  background: var(--bg-hover);
}

.overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.5);
  z-index: 90;
}

.sidebar {
  width: var(--sidebar-width);
  min-width: var(--sidebar-width);
  background: var(--bg-secondary);
  border-right: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  transition: transform 0.3s ease;
  z-index: 100;
}

.player-area {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 24px 32px;
  overflow-y: auto;
}

.player-header {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 24px;
  gap: 16px;
}

.logo {
  font-size: 22px;
  font-weight: 700;
  background: linear-gradient(135deg, var(--accent), #25f4ee);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  flex-shrink: 0;
}

.device-switcher {
  display: flex;
  gap: 8px;
  background: var(--bg-card);
  padding: 4px;
  border-radius: 10px;
  flex-shrink: 0;
}

.device-btn {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 16px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--text-secondary);
  cursor: pointer;
  font-size: 13px;
  font-weight: 500;
  transition: all 0.25s;
}

.device-btn:hover {
  color: var(--text-primary);
}

.device-btn.active {
  background: var(--accent);
  color: #fff;
  box-shadow: 0 2px 12px rgba(254, 44, 85, 0.4);
}

@media (max-width: 1024px) {
  .sidebar {
    position: fixed;
    left: 0;
    top: 0;
    bottom: 0;
    transform: translateX(-100%);
    box-shadow: 4px 0 24px rgba(0, 0, 0, 0.5);
  }

  .sidebar.open {
    transform: translateX(0);
  }

  .player-area {
    padding: 16px;
  }

  .player-header {
    flex-wrap: wrap;
    margin-bottom: 16px;
  }

  .logo {
    font-size: 18px;
  }

  .device-btn {
    padding: 6px 12px;
    font-size: 12px;
  }
}

@media (max-width: 768px) {
  .player-area {
    padding: 12px;
  }

  .player-header {
    margin-bottom: 12px;
  }

  .logo {
    font-size: 16px;
  }

  .device-switcher {
    padding: 3px;
    gap: 4px;
  }

  .device-btn {
    padding: 5px 10px;
    font-size: 11px;
  }

  .device-btn svg {
    width: 14px;
    height: 14px;
  }
}

@media (max-width: 480px) {
  .player-header {
    flex-direction: column;
    align-items: flex-start;
  }

  .device-switcher {
    width: 100%;
    justify-content: center;
  }

  .device-btn {
    flex: 1;
    justify-content: center;
  }
}
</style>
