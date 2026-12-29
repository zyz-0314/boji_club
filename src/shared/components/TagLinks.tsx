import { useNavigate } from 'react-router-dom';

export function TagLinks({ tags }: { tags: string[] }) {
  const navigate = useNavigate();
  return (
    <div className="flex flex-wrap gap-1.5">
      {tags.map((tag) => (
        <button
          key={tag}
          type="button"
          onClick={() => navigate(`/history?tag=${encodeURIComponent(tag)}`)}
          className="chip"
        >
          {tag}
        </button>
      ))}
    </div>
  );
}
