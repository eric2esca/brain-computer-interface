export type RawEpochMessage = {
  type: 'raw';
  timestamp: number;
  samplingRate: number;
  channelNames: string[];
  data: number[][];
};

export type PowerByBandMessage = {
  type: 'powerByBand';
  timestamp: number;
  channelNames: string[];
  delta: number[];
  theta: number[];
  alpha: number[];
  beta: number[];
  gamma: number[];
};

export type StatusMessage = {
  type: 'status';
  status: 'starting' | 'connected' | 'error';
  message: string;
};

export type CommandMessage = {
  type: 'command';
  command: 'neutral' | 'left' | 'right' | 'up' | 'down' | 'click';
  confidence: number; // 0–1
  timestamp: number;
};

export type ServerMessage =
  | RawEpochMessage
  | PowerByBandMessage
  | StatusMessage
  | CommandMessage;
