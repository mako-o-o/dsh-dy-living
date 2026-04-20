<template>
  <div class="danmaku-container">
    <div ref="messagesContainer" class="danmaku-area">
      <div class="messages-wrapper">
        <div
          v-for="msg in normalMessages"
          :key="msg.id"
          class="danmaku-item"
        >
          <img v-if="msg.user?.avatar" :src="msg.user.avatar" class="user-avatar" alt="" />
          <div v-else class="user-avatar-placeholder">{{ msg.user?.name?.[0] || '?' }}</div>
          <span class="user-name">{{ msg.user?.name || '匿名' }}</span>
          <span class="message-content">{{ msg.content }}</span>
        </div>
      </div>
    </div>
    <div class="enter-area">
      <div ref="enterMessagesContainer" class="enter-messages-wrapper">
        <div
          v-for="msg in enterMessages"
          :key="msg.id"
          class="enter-item"
        >
          <img v-if="msg.user?.avatar" :src="msg.user.avatar" class="enter-avatar" alt="" />
          <div v-else class="enter-avatar-placeholder">{{ msg.user?.name?.[0] || '?' }}</div>
          <span class="user-name">{{ msg.user?.name || '匿名' }}</span>
          <span class="enter-text">进入直播间</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, nextTick } from 'vue'

const props = defineProps({
  messages: {
    type: Array,
    default: () => []
  }
})

const messagesContainer = ref(null)
const enterMessagesContainer = ref(null)
const maxNormalMessages = 50
const maxEnterMessages = 1

const normalMessages = ref([])
const enterMessages = ref([])

watch(() => props.messages, (newMessages) => {
  if (!newMessages || newMessages.length === 0) return

  const lastMessage = newMessages[newMessages.length - 1]
  
  if (lastMessage.method === 'WebcastMemberMessage') {
    handleEnterMessage(lastMessage)
  } else {
    handleNormalMessage(lastMessage)
  }
}, { deep: true })

function handleNormalMessage(msg) {
  if (!msg.user?.name || msg.user.name === '匿名') return
  normalMessages.value.push(msg)
  if (normalMessages.value.length > maxNormalMessages) normalMessages.value.shift()
  scrollToBottom()
}

function handleEnterMessage(msg) {
  if (!msg.user?.name || msg.user.name === '匿名') return
  enterMessages.value.push(msg)
  if (enterMessages.value.length > maxEnterMessages) enterMessages.value.shift()
  scrollToEnterBottom()
}

function scrollToBottom() {
  nextTick(() => {
    messagesContainer.value?.scrollTo(0, messagesContainer.value.scrollHeight)
  })
}

function scrollToEnterBottom() {
  nextTick(() => {
    enterMessagesContainer.value?.scrollTo(0, enterMessagesContainer.value.scrollHeight)
  })
}

function clearMessages() {
  normalMessages.value = []
  enterMessages.value = []
}

defineExpose({
  clearMessages
})
</script>

<style scoped>
.danmaku-container {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: 30%;
  background: transparent;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.danmaku-area {
  flex: 1;
  overflow-y: auto;
  padding: 6px 10px;
  scroll-behavior: smooth;
}

.messages-wrapper {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
}

.danmaku-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 6px;
  background: rgba(0, 0, 0, 0.2);
  border-radius: 10px;
  animation: fadeIn 0.3s ease;
  max-width: 100%;
}

@keyframes fadeIn {
  from {
    opacity: 0;
    transform: translateY(10px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.user-avatar {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  object-fit: cover;
  flex-shrink: 0;
  border: 1px solid rgba(255, 255, 255, 0.2);
}

.user-avatar-placeholder {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  font-size: 10px;
  font-weight: 600;
  flex-shrink: 0;
}

.user-name {
  color: #87CEEB;
  font-size: 10px;
  flex-shrink: 0;
  max-width: 60px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.message-content {
  color: #fff;
  font-size: 11px;
  flex: 0 1 auto;
  word-break: break-all;
  line-height: 1.3;
}

.enter-area {
  height: 32px;
  background: transparent;
  border-top: 1px solid rgba(255, 255, 255, 0.1);
  overflow: hidden;
  position: relative;
}

.enter-messages-wrapper {
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  padding: 4px 10px;
  gap: 2px;
  overflow-y: auto;
  scroll-behavior: smooth;
}

.enter-item {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  background: rgba(0, 0, 0, 0.2);
  border-radius: 16px;
  white-space: nowrap;
}

.enter-avatar {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  object-fit: cover;
  border: 1px solid rgba(254, 44, 85, 0.3);
}

.enter-avatar-placeholder {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: linear-gradient(135deg, #fe2c55 0%, #ff6b6b 100%);
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  font-size: 8px;
  font-weight: 600;
}

.enter-text {
  color: #fff;
  font-size: 10px;
}

.danmaku-area::-webkit-scrollbar {
  width: 4px;
}

.danmaku-area::-webkit-scrollbar-track {
  background: transparent;
}

.danmaku-area::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.2);
  border-radius: 2px;
}

.danmaku-area::-webkit-scrollbar-thumb:hover {
  background: rgba(255, 255, 255, 0.3);
}

@media (max-width: 768px) {
  .danmaku-container {
    height: 35%;
  }

  .danmaku-area {
    padding: 4px 8px;
  }

  .messages-wrapper {
    gap: 1px;
  }

  .danmaku-item {
    padding: 1px 4px;
    gap: 3px;
  }

  .user-avatar,
  .user-avatar-placeholder {
    width: 16px;
    height: 16px;
    font-size: 8px;
  }

  .user-name {
    font-size: 9px;
    max-width: 40px;
  }

  .message-content {
    font-size: 10px;
  }

  .enter-area {
    height: 28px;
  }

  .enter-messages-wrapper {
    padding: 3px 8px;
  }

  .enter-item {
    padding: 1px 6px;
    gap: 3px;
  }

  .enter-avatar,
  .enter-avatar-placeholder {
    width: 14px;
    height: 14px;
    font-size: 7px;
  }

  .enter-text {
    font-size: 9px;
  }

  .danmaku-area::-webkit-scrollbar {
    width: 3px;
  }
}

@media (max-width: 480px) {
  .danmaku-container {
    height: 40%;
  }

  .danmaku-area {
    padding: 3px 6px;
  }

  .danmaku-item {
    padding: 1px 3px;
    gap: 2px;
  }

  .user-avatar,
  .user-avatar-placeholder {
    width: 14px;
    height: 14px;
    font-size: 7px;
  }

  .user-name {
    font-size: 8px;
    max-width: 30px;
  }

  .message-content {
    font-size: 9px;
  }

  .enter-area {
    height: 24px;
  }

  .enter-messages-wrapper {
    padding: 2px 6px;
  }

  .enter-item {
    padding: 1px 4px;
    gap: 2px;
  }

  .enter-avatar,
  .enter-avatar-placeholder {
    width: 12px;
    height: 12px;
    font-size: 6px;
  }

  .enter-text {
    font-size: 8px;
  }
}
</style>
