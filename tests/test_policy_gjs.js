import Gio from 'gi://Gio';
import GIRepository from 'gi://GIRepository?version=3.0';

// 以和扩展相同的方式，从独立目录加载 C 核心。
const repository = GIRepository.Repository.dup_default();
repository.prepend_search_path(ARGV[0]);
repository.prepend_library_path(ARGV[0]);
const settings = new Gio.Settings({schema_id: 'org.gnome.shell.extensions.window-pins'});
const policy = imports.gi.WindowPinsNative.Policy.new(settings);

if (!policy.add_rule('编辑器|草稿') || !policy.should_pin('编辑器', '报告草稿'))
    throw new Error('GJS 无法通过 C 核心匹配规则');

let writing = false;
const changedId = settings.connect('changed::saved-pins', () => {
    writing = policy.is_writing_saved();
    if (!policy.should_pin('browser', '日报'))
        writing = false;
});
policy.record_pin(4294967300, 'Browser', '日报');
if (!writing || !policy.should_pin('browser', '日报 · 浏览器'))
    throw new Error('手动置顶记录未写入');

settings.disconnect(changedId);
policy.record_unpin(4294967300, 'Browser', '新标题');
if (settings.get_strv('saved-pins').length !== 0)
    throw new Error('窗口标题变化后未清理恢复记录');
