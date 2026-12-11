import { useState } from 'react';
import { type StyleProp, View, type ViewStyle } from 'react-native';
import { Image, type ImageSource, type ImageStyle } from 'expo-image';

interface Props {
  /** Tried in order: the next one is loaded when one fails. */
  sources: ImageSource[];
  style: StyleProp<ImageStyle>;
  placeholderStyle: StyleProp<ViewStyle>;
}

/**
 * expo-image decodes each picture at the size of its frame: a 24-megapixel photo kept on the
 * phone costs no more memory in the list than a small thumbnail.
 */
export function FallbackImage({ sources, style, placeholderStyle }: Props) {
  const [failed, setFailed] = useState(0);
  const source = sources[failed];
  if (source === undefined) return <View style={placeholderStyle} />;
  return (
    <Image
      source={source}
      style={style}
      contentFit="cover"
      transition={150}
      onError={() => setFailed((n) => n + 1)}
    />
  );
}
