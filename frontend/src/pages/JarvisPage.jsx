import ModulePlaceholder from '../components/ui/ModulePlaceholder.jsx';

export default function JarvisPage() {
  return (
    <ModulePlaceholder
      moduleId="jarvis"
      planned={[
        'Chat with suggested commands and timestamps',
        'Voice input and spoken replies (browser speech APIs)',
        'Commands that control the globe, risk analysis and travel planning',
        'Amazon Bedrock when available, with a local command mode as fallback',
      ]}
    />
  );
}
