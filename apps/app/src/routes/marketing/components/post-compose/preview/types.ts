export type PreviewCardProps = {
  /** The account's name on that channel. */
  name: string;
  text: string;
  imageUrls: string[];
  /** "Vừa xong" or the scheduled time. */
  time: string;
  /** AI is writing this version. */
  writing?: boolean;
};
