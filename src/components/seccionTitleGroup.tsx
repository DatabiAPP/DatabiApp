type SeccionTitleGroupProps = {
  title: string;
  description: string;
};

export function SeccionTitleGroup({ title, description }: SeccionTitleGroupProps) {
  return (
    <div className="my-4">
      <h2 className="text-3xl font-bold tracking-tight text-zinc-900">{title}</h2>
      <p className="mt-2 text-zinc-600">{description}</p>
    </div>
  );
}
