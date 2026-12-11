import { useState } from 'react';
import {
  Image,
  type ImageSourcePropType,
  type ImageStyle,
  type StyleProp,
  View,
  type ViewStyle,
} from 'react-native';

interface Props {
  /** Tried in order: the next one is loaded when one fails. */
  sources: ImageSourcePropType[];
  style: StyleProp<ImageStyle>;
  placeholderStyle: StyleProp<ViewStyle>;
}

export function FallbackImage({ sources, style, placeholderStyle }: Props) {
  const [failed, setFailed] = useState(0);
  const source = sources[failed];
  if (source === undefined) return <View style={placeholderStyle} />;
  return (
    <Image
      source={source}
      style={style}
      resizeMode="cover"
      onError={() => setFailed((n) => n + 1)}
    />
  );
}
