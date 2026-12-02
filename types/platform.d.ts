import * as minato from 'minato';

type AudioInput = ArrayBufferView | ArrayBuffer

interface SilkAudioResult {
  data: Uint8Array
  /** 音频时长，单位为毫秒。 */
  duration: number
}

interface SilkService {
  /** WAV 数据的采样率可填 0；裸 PCM 需指定采样率。 */
  encode(input: AudioInput, sampleRate: number): Promise<SilkAudioResult>
  decode(input: AudioInput, sampleRate: number): Promise<SilkAudioResult>
  getDuration(data: AudioInput, frameMs?: number): number
  isSilk(data: AudioInput): boolean
  isWav(data: AudioInput): boolean
  getWavFileInfo(data: AudioInput): {
    chunkInfo: { chunkId: string; dataOffset: number; dataLength: number }[]
    fmt: { formatCode: number; numberOfChannels: number; sampleRate: number; bytesPerSec: number; bytesPerFrame: number; bitsPerSample: number }
  }
  /** AuraBot 的文件接口：返回 QQ 可发送的腾讯 SILK 文件的绝对路径。 */
  transfer(absolutePath: string): Promise<string>
}

interface TableData {
  name: string
  fields: Record<string, any>
  config: {
    primary: string | string[]
    autoInc?: boolean
    unique?: any[]
    indexes?: any[]
    foreign?: Record<string, any>
  }
  sequence: number
  rows: Record<string, any>[]
}
interface IdentityKey {
  platform: string
  botId: string
  kind: 'user' | 'private' | 'group' | 'channel'
  id: string
}
interface IdentityAccess {
  list(
    table: 'users' | 'channels',
    platform: string,
    botId: string,
    query: string,
    limit: number,
    offset: number,
  ): {
    rows: (IdentityKey & { name: string; nickname?: string; effective: number; seen: number })[]
    more: boolean
  }
  validateLevel(key: IdentityKey, value: number): void
  /** Publish identity_subject changes only after committing them on this provider. */
  publish(changes: {key:IdentityKey; patch:Record<string,any>|null}[]):void
}
// A native Minato provider may execute its own queries (e.g. a LevelDB-backed driver).
interface NativeBackend {
  kind: 'minato'
  open(context: { directory: IdentityAccess }): Promise<{
    service: minato.Database
    freeze(): Promise<() => void>
    exportTables(): Promise<TableData[]>
    close(): Promise<void>
  }>
  replace(tables: TableData[]): Promise<void>
  load(): Promise<TableData[]>
}
interface RecordBackend {
  kind: 'records'
  load(): TableData[]
  commit(tables: TableData[], deleted: string[]): void
  replace(tables: TableData[]): void
  legacyJournal?: string
  initialized(): boolean
}

interface Login {
  sn?: number
  adapter?: string
  features?: string[]
  platform: string
  user: User
  status: 0 | 1 | 2 | 3 | 4
}

interface Page<T> { data: T[]; next?: string }
interface GuildRole { id: string; name?: string }
type NativeOptions = { timeoutMs?: number }
type NativeMethod = <T = any>(params?: Record<string, unknown>, options?: NativeOptions) => Promise<T>
interface NativeApi {
  <T = any>(action: string, params?: Record<string, unknown>, options?: NativeOptions): Promise<T>
  [action: string]: NativeMethod
}

interface ProtocolMethods {
  supportsEvent(event: string): boolean | undefined
  supportsApi(method: string): boolean
  getLogin(): Promise<Login>
  editMessage(channelId: string, messageId: string, content: unknown): Promise<void>
  handleFriendRequest(messageId: string, approve: boolean, comment?: string): Promise<void>
  handleGuildMemberRequest(messageId: string, approve: boolean, comment?: string): Promise<void>
  handleGuildRequest(messageId: string, approve: boolean, comment?: string): Promise<void>
  getGuildMember(guildId: string, userId: string): Promise<GuildMember>
  getGuildMemberList(guildId: string, next?: string): Promise<Page<GuildMember>>
  kickGuildMember(guildId: string, userId: string, permanent?: boolean): Promise<void>
  muteGuildMember(guildId: string, userId: string, duration: number, reason?: string): Promise<void>
  createDirectChannel(userId: string): Promise<Channel>
  createChannel(guildId: string, data: Partial<Channel>): Promise<Channel>
  updateChannel(channelId: string, data: Partial<Channel>): Promise<void>
  deleteChannel(channelId: string): Promise<void>
  getGuildRoleList(guildId: string, next?: string): Promise<Page<GuildRole>>
  createGuildRole(guildId: string, data: Partial<GuildRole>): Promise<GuildRole>
  updateGuildRole(guildId: string, roleId: string, data: Partial<GuildRole>): Promise<void>
  deleteGuildRole(guildId: string, roleId: string): Promise<void>
  setGuildMemberRole(guildId: string, userId: string, roleId: string): Promise<void>
  unsetGuildMemberRole(guildId: string, userId: string, roleId: string): Promise<void>
  clearReaction(channelId: string, messageId: string, emoji?: string): Promise<void>
  getReactionList(channelId: string, messageId: string, emoji: string, next?: string): Promise<Page<User>>
  getFriendPage(next?: string): Promise<Page<User>>
  getGuildPage(next?: string): Promise<Page<Guild>>
  getChannelPage(guildId: string, next?: string): Promise<Page<Channel>>
  getFriendIter(): AsyncIterable<User>
  getGuildIter(): AsyncIterable<Guild>
  getChannelIter(guildId: string): AsyncIterable<Channel>
  getGuildMemberIter(guildId: string): AsyncIterable<GuildMember>
  getGuildRoleIter(guildId: string): AsyncIterable<GuildRole>
  getReactionIter(channelId: string, messageId: string, emoji: string): AsyncIterable<User>
  getMessageIter(channelId: string): AsyncIterable<Message>
  broadcast(channels: readonly string[], content: unknown, delay?: number): Promise<string[]>
}

type ConnectedBot = BotLike & ProtocolMethods & {
  internal: NativeApi
  readonly sid: `${string}:${string}`
  readonly userId: string
  readonly user: Readonly<User>
  readonly name?: string
  readonly nick?: string
  readonly avatar?: string
  readonly isActive: boolean
}
type RequiredAdapterFields = 'id' | 'platform' | 'selfId' | 'status' | 'supports' | 'sendMessage' | 'sendPrivateMessage'
type AdapterBot = Pick<BotLike, RequiredAdapterFields>
  & Partial<Omit<BotLike, RequiredAdapterFields | 'internal'> & ProtocolMethods>
  & Partial<Pick<ConnectedBot, 'user' | 'name' | 'nick' | 'avatar'>>
  & { internal?: BotLike['internal'] | Record<string, NativeMethod> }

type BotStatus = 'registered' | 'connecting' | 'online' | 'offline' | 'error'

type Capability =
  | 'text'
  | 'at'
  | 'face'
  | 'image'
  | 'voice'
  | 'video'
  | 'file'
  | 'forward'
  | 'markdown'
  | 'html'
  | 'satori'
  | 'quote'
  | `${string}:${string}`
  | 'reaction'

interface SendOptions {
  /** Author of the incoming message when sending a reply. */
  sourceUserId?: string
  proactive?: boolean
  proactiveCause?: string
  replyTo?: string
  timeoutMs?: number
}

interface User {
  id: string
  name?: string
  nick?: string
  avatar?: string
  isBot?: boolean
  raw?: unknown
}

interface Guild {
  id: string
  name?: string
  avatar?: string
  raw?: unknown
}

type ChannelType = 'text' | 'voice' | 'category' | 'direct'

interface Channel {
  id: string
  type: ChannelType
  name?: string
  guildId?: string
  parentId?: string
  raw?: unknown
}

interface GuildMember {
  user: User
  nick?: string
  roles?: string[]
  joinedAt?: number
  raw?: unknown
}

interface Message {
  userName?: string
  channelType?: 'private' | 'group' | 'channel'
  id: string
  channelId: string
  userId: string
  content: string
  elements?: Element[]
  createdAt?: number
  raw?: unknown
}

interface MessagePage {
  data: Message[]
  prev?: string
  next?: string
}

interface MessageQuery {
  direction?: 'before' | 'after' | 'around'
  /** 默认使用频道 ID。按私聊用户 ID 查询时，由适配器解析直聊频道。 */
  address?: 'channel' | 'user'
  channelType?: Message['channelType']
  limit?: number
  /** 平台分页游标；不传取最近一页。 */
  next?: string
  order?: 'asc' | 'desc'
}

/** 聊天里收到的文件。`id`/`extra` 是平台给的取件凭据，原样交还给 `getFileUrl`。 */
interface FileRef {
  name: string
  id?: string
  url?: string
  extra?: Record<string, unknown>
}

interface BotLike {
  /** Native actions explicitly supported by the current adapter connection. */
  /** Adapter-specific element names accepted from model replies. */
  readonly replyElements?: readonly string[]
  readonly replyElementHint?: string
  readonly nativeActions?: readonly string[]
  readonly id: string
  readonly platform: string
  readonly selfId: string
  readonly status: BotStatus
  supports(capability: Capability): boolean

  sendMessage(channelId: string, content: unknown, options?: SendOptions): Promise<unknown>
  sendPrivateMessage(userId: string, content: unknown, options?: SendOptions): Promise<unknown>

  getSelfId(): string
  getSelf(): Promise<User>
  getUser(userId: string): Promise<User>
  getFriendList(): Promise<User[]>

  getGuild(guildId: string): Promise<Guild>
  getGuildList(): Promise<Guild[]>
  getUserList(guildId: string): Promise<GuildMember[]>

  getChannel(channelId: string, type?: Message['channelType']): Promise<Channel>
  getChannelList(guildId: string): Promise<Channel[]>

  getMessage(channelId: string, messageId: string): Promise<Message>
  getMessagePage(channelId: string, query?: MessageQuery): Promise<MessagePage>
  getMessageList(channelId: string, query?: MessageQuery): Promise<Message[]>
  deleteMessage(channelId: string, messageId: string | readonly string[]): Promise<void>
  updateMessage(channelId: string, messageId: string, content: unknown): Promise<Message>

  /** 平台原生调用：QQ 是 OneBot action，Telegram 是 Bot API 方法名。没有原生口的平台抛 UnsupportedApiError。 */
  /** OneBot 适配器提供的原生协议请求。 */
  _request?<T = any>(action: string, params?: Record<string, unknown>, options?: { timeoutMs?: number }): Promise<T>
  internal<T = any>(action: string, params?: Record<string, unknown>, options?: { timeoutMs?: number }): Promise<T>

  createReaction(channelId: string, messageId: string, emoji: string, channelType?: 'private' | 'group'): Promise<void>
  deleteReaction(channelId: string, messageId: string, emoji: string): Promise<void>

  /** 显示「正在输入」。平台没有这个能力时什么也不做。 */
  sendTyping(channelId: string, type?: Message['channelType']): Promise<void>
  /** 把聊天文件换成可下载地址；拿不到返回空串。 */
  getFileUrl(channelId: string, file: FileRef, type?: Message['channelType']): Promise<string>
}

/**
 * 消息元素：入站出站共用的一棵树，平台差异留给适配器。
 *
 * 写法与 Satori 对齐：`<text>你好</text>`、`<img src="…"/>`、`<file src="…"/>`。
 * 内部只认「类型 + 属性 + 子节点」，不认任何具体平台的字段名。
 */

interface Element {
  /** 元素类型：text / at / image / voice / video / file / face / quote / forward …… */
  type: string
  /**
   * 属性表。文本用 `content`，媒体统一用 `url`（转 Satori 时映射成 `src`）。
   * 不认识的属性照样能带，能不能发出去由适配器能力表决定。
   */
  attrs: Record<string, any>
  children?: Element[]
}

/** 能喂给 `h()` / `h.parse()` / 发送接口的所有形态。 */
type ElementSource = string | Element | Element[] | null | undefined

/** `h.select()` 的选择器：类型名，或自定义断言。 */
type Selector = string | ((element: Element) => boolean)

/**
 * 宿主注入的全局 `h`（无需导入）。
 *
 * 既能当构造函数用，也带一批快捷方法与解析/序列化工具。
 */
interface ElementFactory {
  (type: string, attrs?: Record<string, any>, children?: Element[]): Element
  text(content: string): Element
  at(id: string | number, name?: string): Element
  image(url: string, extra?: Record<string, any>): Element
  voice(url: string, extra?: Record<string, any>): Element
  video(url: string, extra?: Record<string, any>): Element
  file(url: string, name?: string): Element
  face(id: string | number): Element
  quote(id: string | number): Element
  forward(idOrChildren: string | number | Element[]): Element
  parse(source: string): Element[]
  stringify(source: ElementSource): string
  select(source: ElementSource, selector: Selector): Element[]
  normalize(source: ElementSource): Element[]
  /** 按平台能力把发不出去的元素换成文字占位符。 */
  degrade(source: ElementSource, supports: (capability: Capability) => boolean): Element[]
  isElement(value: unknown): value is Element
}

/**
 * 发送目标：所有出站消息最后都落成一个 Target。
 *
 * 适配器、Session、Bot 三处共用这一套结构，谁也别自己发明「发给谁」的写法。
 * 群里发群号、私聊发用户号、频道发频道号，靠 `type` 区分。
 */

type TargetType = 'group' | 'private' | 'channel'

interface Target {
  /** 平台名：qq / discord / telegram …… 与 BotLike.platform 同源。 */
  platform: string
  /** 具体哪个机器人实例。同一个平台可以挂多个号。 */
  botId: string
  type: TargetType
  /** 群号 / 用户号 / 频道号，统一存字符串。 */
  id: string
}

interface MessageQuote {
  id: string
  channelId: string
  userId?: string
  content?: string
  createdAt?: number
  deletedAt?: number
}

interface MessageEvent {
  id: string
  sn?: number
  type: 'message-created'
  timestamp: number
  login: Login
  user: User
  channel: { id: string; type: 0 | 1; name?: string }
  guild?: { id: string; name?: string }
  message: { id?: string; content: string; elements: Element[]; quote?: MessageQuote }
}

export type { AdapterBot, BotStatus, Capability, Channel, ChannelType, ConnectedBot, Element, ElementFactory, ElementSource, FileRef, Guild, GuildMember, GuildRole, Login, Message, MessageEvent, MessagePage, MessageQuery, MessageQuote, NativeApi, NativeBackend, Page, ProtocolMethods, RecordBackend, Selector, SendOptions, SilkAudioResult, SilkService, TableData, Target, User };
