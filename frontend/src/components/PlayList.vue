<template>
  <div class="playlist">
    <div class="playlist-header">
      <h2 class="playlist-title">播放列表</h2>
      <span class="playlist-count">{{ items.length }}</span>
    </div>

    <!-- 添加直播间 -->
    <form class="add-form" @submit.prevent="onSubmit">
      <input
        v-model="inputUrl"
        class="add-input"
        type="text"
        placeholder="输入直播间链接或房间号..."
        :disabled="loading"
      />
      <button class="add-btn" type="submit" :disabled="loading || !inputUrl.trim()">
        <template v-if="loading">
          <span class="spinner"></span>
        </template>
        <template v-else>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
        </template>
      </button>
    </form>

    <!-- 列表 -->
    <div class="playlist-items" v-if="items.length">
      <div
        v-for="(item, index) in items"
        :key="index"
        :class="['playlist-item', { active: index === activeIndex }]"
        @click="$emit('select', index)"
      >
        <div class="item-indicator">
          <div v-if="index === activeIndex && item.isReady" class="playing-bars">
            <span></span><span></span><span></span>
          </div>
          <span v-else class="item-number">{{ index + 1 }}</span>
        </div>
        <div class="item-info">
          <div class="item-title">{{ item.title }}</div>
          <div class="item-meta">
            <span class="quality-tag">{{ item.quality }}</span>
            <span class="type-tag">{{ item.streamType.toUpperCase() }}</span>
            <span v-if="!item.isReady" class="status-tag">未播放</span>
          </div>
        </div>
        <!-- 移除按钮 -->
        <button class="item-remove" @click.stop="$emit('remove', index)" title="移除">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>
    </div>

    <!-- 空状态 -->
    <div class="empty-state" v-else>
      <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" opacity="0.3">
        <path d="M9 18V5l12-2v13" />
        <circle cx="6" cy="18" r="3" />
        <circle cx="18" cy="16" r="3" />
      </svg>
      <p>暂无直播</p>
      <p class="empty-hint">输入抖音直播间链接或房间号添加</p>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue'

defineProps({
  items: { type: Array, default: () => [] },
  activeIndex: { type: Number, default: -1 },
  loading: { type: Boolean, default: false },
})

const emit = defineEmits(['add', 'select', 'remove'])

const inputUrl = ref('646454278948')

function onSubmit() {
  const url = inputUrl.value.trim()
  if (!url) return
  emit('add', url)
  inputUrl.value = '646454278948'
}
</script>

<style scoped>
.playlist {
  display: flex;
  flex-direction: column;
  height: 100%;
  padding: 20px 0;
}

.playlist-header {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 20px;
  margin-bottom: 16px;
}

.playlist-title {
  font-size: 17px;
  font-weight: 600;
  color: var(--text-primary);
}

.playlist-count {
  background: var(--accent);
  color: #fff;
  font-size: 11px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 10px;
  min-width: 20px;
  text-align: center;
}

.add-form {
  display: flex;
  gap: 8px;
  padding: 0 16px;
  margin-bottom: 16px;
}

.add-input {
  flex: 1;
  height: 40px;
  padding: 0 14px;
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 10px;
  color: var(--text-primary);
  font-size: 13px;
  outline: none;
  transition: border-color 0.2s;
}

.add-input:focus {
  border-color: var(--accent);
}

.add-input::placeholder {
  color: var(--text-secondary);
}

.add-input:disabled {
  opacity: 0.5;
}

.add-btn {
  width: 40px;
  height: 40px;
  border: none;
  border-radius: 10px;
  background: var(--accent);
  color: #fff;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;
  flex-shrink: 0;
}

.add-btn:hover:not(:disabled) {
  background: var(--accent-hover);
  transform: scale(1.05);
}

.add-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.spinner {
  width: 16px;
  height: 16px;
  border: 2px solid rgba(255, 255, 255, 0.3);
  border-top-color: #fff;
  border-radius: 50%;
  animation: spin 0.6s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.playlist-items {
  flex: 1;
  overflow-y: auto;
  padding: 0 8px;
}

.playlist-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px;
  border-radius: 10px;
  cursor: pointer;
  transition: all 0.2s;
  position: relative;
}

.playlist-item:hover {
  background: var(--bg-hover);
}

.playlist-item.active {
  background: rgba(254, 44, 85, 0.1);
  border: 1px solid rgba(254, 44, 85, 0.2);
}

.playlist-item:not(.active) {
  border: 1px solid transparent;
}

.item-indicator {
  width: 28px;
  height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.item-number {
  font-size: 13px;
  color: var(--text-secondary);
  font-weight: 500;
}

.playing-bars {
  display: flex;
  align-items: flex-end;
  gap: 2px;
  height: 16px;
}

.playing-bars span {
  width: 3px;
  background: var(--accent);
  border-radius: 2px;
  animation: bar 0.8s ease-in-out infinite;
}

.playing-bars span:nth-child(1) { height: 60%; animation-delay: 0s; }
.playing-bars span:nth-child(2) { height: 100%; animation-delay: 0.2s; }
.playing-bars span:nth-child(3) { height: 40%; animation-delay: 0.4s; }

@keyframes bar {
  0%, 100% { transform: scaleY(0.4); }
  50% { transform: scaleY(1); }
}

.item-info {
  flex: 1;
  min-width: 0;
}

.item-title {
  font-size: 13px;
  font-weight: 500;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  margin-bottom: 4px;
}

.item-meta {
  display: flex;
  gap: 6px;
}

.quality-tag, .type-tag {
  font-size: 10px;
  padding: 1px 6px;
  border-radius: 4px;
  font-weight: 500;
}

.quality-tag {
  background: rgba(37, 244, 238, 0.15);
  color: #25f4ee;
}

.type-tag {
  background: rgba(254, 44, 85, 0.15);
  color: var(--accent);
}

.item-remove {
  width: 28px;
  height: 28px;
  border: none;
  background: transparent;
  color: var(--text-secondary);
  cursor: pointer;
  border-radius: 6px;
  display: flex;
  align-items: center;
  justify-content: center;
  opacity: 0;
  transition: all 0.2s;
  flex-shrink: 0;
}

.playlist-item:hover .item-remove {
  opacity: 1;
}

.item-remove:hover {
  background: rgba(254, 44, 85, 0.2);
  color: var(--accent);
}

.item-play {
  width: 28px;
  height: 28px;
  border: none;
  background: var(--accent);
  color: #fff;
  cursor: pointer;
  border-radius: 6px;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;
  flex-shrink: 0;
  margin-right: 4px;
}

.item-play:hover {
  background: var(--accent-hover);
  transform: scale(1.1);
}

.status-tag {
  font-size: 10px;
  padding: 1px 6px;
  border-radius: 4px;
  font-weight: 500;
  background: rgba(255, 255, 255, 0.1);
  color: var(--text-secondary);
}

.empty-state {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  color: var(--text-secondary);
  padding: 40px 20px;
}

.empty-state p {
  font-size: 14px;
}

.empty-hint {
  font-size: 12px !important;
  opacity: 0.6;
}

@media (max-width: 1024px) {
  .playlist {
    padding: 16px 0;
  }

  .playlist-header {
    padding: 0 16px;
    margin-bottom: 12px;
  }

  .playlist-title {
    font-size: 16px;
  }

  .add-form {
    padding: 0 12px;
    margin-bottom: 12px;
  }

  .add-input {
    height: 36px;
    font-size: 12px;
  }

  .add-btn {
    width: 36px;
    height: 36px;
  }

  .playlist-items {
    padding: 0 6px;
  }

  .playlist-item {
    padding: 10px;
    gap: 10px;
  }

  .item-indicator {
    width: 24px;
    height: 24px;
  }

  .item-number {
    font-size: 12px;
  }

  .playing-bars {
    height: 14px;
  }

  .playing-bars span {
    width: 2px;
  }

  .item-title {
    font-size: 12px;
  }

  .item-remove,
  .item-play {
    width: 24px;
    height: 24px;
  }
}

@media (max-width: 768px) {
  .playlist {
    padding: 12px 0;
  }

  .playlist-header {
    padding: 0 12px;
    margin-bottom: 10px;
  }

  .playlist-title {
    font-size: 15px;
  }

  .add-form {
    padding: 0 10px;
    margin-bottom: 10px;
    gap: 6px;
  }

  .add-input {
    height: 34px;
    font-size: 12px;
    padding: 0 12px;
  }

  .add-btn {
    width: 34px;
    height: 34px;
  }

  .playlist-items {
    padding: 0 4px;
  }

  .playlist-item {
    padding: 8px;
    gap: 8px;
  }

  .item-indicator {
    width: 22px;
    height: 22px;
  }

  .item-number {
    font-size: 11px;
  }

  .playing-bars {
    height: 12px;
  }

  .item-title {
    font-size: 11px;
  }

  .quality-tag,
  .type-tag,
  .status-tag {
    font-size: 9px;
    padding: 1px 4px;
  }

  .item-remove,
  .item-play {
    width: 22px;
    height: 22px;
  }

  .empty-state {
    padding: 30px 16px;
  }

  .empty-state p {
    font-size: 13px;
  }

  .empty-hint {
    font-size: 11px !important;
  }
}

@media (max-width: 480px) {
  .playlist {
    padding: 10px 0;
  }

  .playlist-header {
    padding: 0 10px;
    margin-bottom: 8px;
  }

  .playlist-title {
    font-size: 14px;
  }

  .add-form {
    padding: 0 8px;
    margin-bottom: 8px;
  }

  .add-input {
    height: 32px;
    font-size: 11px;
    padding: 0 10px;
  }

  .add-btn {
    width: 32px;
    height: 32px;
  }

  .playlist-items {
    padding: 0 4px;
  }

  .playlist-item {
    padding: 6px 8px;
    gap: 6px;
  }

  .item-indicator {
    width: 20px;
    height: 20px;
  }

  .item-number {
    font-size: 10px;
  }

  .playing-bars {
    height: 10px;
  }

  .item-title {
    font-size: 10px;
  }

  .quality-tag,
  .type-tag,
  .status-tag {
    font-size: 8px;
    padding: 1px 3px;
  }

  .item-remove,
  .item-play {
    width: 20px;
    height: 20px;
  }

  .item-remove svg {
    width: 12px;
    height: 12px;
  }

  .item-play svg {
    width: 14px;
    height: 14px;
  }

  .empty-state {
    padding: 20px 12px;
  }

  .empty-state p {
    font-size: 12px;
  }

  .empty-hint {
    font-size: 10px !important;
  }
}
</style>
