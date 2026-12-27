const Opportunity = require('../models/Opportunity');
const Notification = require('../models/Notification');
const {
  isValidObjectId,
  escapeRegex,
  parseString,
  parseStringList,
  parseEnum,
  parsePagination,
} = require('../utils/validation');
const { BASIC_USER_FIELDS } = require('../utils/projections');

const ALLOWED_TYPES = ['job', 'internship', 'freelance', 'volunteer'];

exports.getOpportunities = async (req, res) => {
  try {
    const typeCheck = parseEnum(req.query.type, ALLOWED_TYPES, { fieldName: 'type' });
    if (!typeCheck.ok) return res.status(400).json({ message: typeCheck.error });

    const skillsCheck = parseStringList(req.query.skills, { fieldName: 'skills' });
    if (!skillsCheck.ok) return res.status(400).json({ message: skillsCheck.error });

    const searchCheck = parseString(req.query.search, { fieldName: 'search', maxLength: 100 });
    if (!searchCheck.ok) return res.status(400).json({ message: searchCheck.error });

    const pagination = parsePagination(req.query, { defaultLimit: 12, maxLimit: 50 });
    if (!pagination.ok) return res.status(400).json({ message: pagination.error });

    const query = { isActive: true };
    if (typeCheck.value) query.type = typeCheck.value;
    if (skillsCheck.value.length > 0) query.skills = { $in: skillsCheck.value };
    if (searchCheck.value) {
      const safeSearch = escapeRegex(searchCheck.value);
      query.$or = [
        { title: { $regex: safeSearch, $options: 'i' } },
        { company: { $regex: safeSearch, $options: 'i' } },
      ];
    }

    const total = await Opportunity.countDocuments(query);
    const opportunities = await Opportunity.find(query)
      .populate('postedBy', BASIC_USER_FIELDS)
      .sort({ createdAt: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit);

    return res.json({
      opportunities,
      total,
      page: pagination.page,
      pages: Math.ceil(total / pagination.limit) || 1,
    });
  } catch {
    return res.status(500).json({ message: 'Server error fetching opportunities' });
  }
};

exports.createOpportunity = async (req, res) => {
  try {
    const { title, company, description, type, skills, location, salary, deadline } = req.body || {};

    const titleCheck = parseString(title, { fieldName: 'Title', maxLength: 150, allowEmpty: false });
    const companyCheck = parseString(company, { fieldName: 'Company', maxLength: 150, allowEmpty: false });
    const descCheck = parseString(description, { fieldName: 'Description', maxLength: 5000, allowEmpty: false });
    if (!titleCheck.ok) return res.status(400).json({ message: titleCheck.error });
    if (!companyCheck.ok) return res.status(400).json({ message: companyCheck.error });
    if (!descCheck.ok) return res.status(400).json({ message: descCheck.error });

    const typeCheck = parseEnum(type || 'job', ALLOWED_TYPES, { fieldName: 'type', allowEmpty: false });
    if (!typeCheck.ok) return res.status(400).json({ message: typeCheck.error });

    const locationCheck = parseString(location || 'Remote', { fieldName: 'Location', maxLength: 150 });
    const salaryCheck = parseString(salary || '', { fieldName: 'Salary', maxLength: 100 });
    if (!locationCheck.ok) return res.status(400).json({ message: locationCheck.error });
    if (!salaryCheck.ok) return res.status(400).json({ message: salaryCheck.error });

    let cleanSkills = [];
    if (Array.isArray(skills)) {
      if (skills.length > 30) {
        return res.status(400).json({ message: 'Too many skills specified' });
      }
      cleanSkills = skills
        .filter((s) => typeof s === 'string')
        .map((s) => s.trim())
        .filter((s) => s.length > 0 && s.length <= 50);
    } else if (typeof skills === 'string') {
      const parsed = parseStringList(skills, { fieldName: 'skills', maxItems: 30 });
      if (!parsed.ok) return res.status(400).json({ message: parsed.error });
      cleanSkills = parsed.value;
    }

    let parsedDeadline = null;
    if (deadline !== undefined && deadline !== null && deadline !== '') {
      const date = new Date(deadline);
      if (Number.isNaN(date.getTime())) {
        return res.status(400).json({ message: 'Invalid deadline date' });
      }
      parsedDeadline = date;
    }

    const opportunity = await Opportunity.create({
      title: titleCheck.value,
      company: companyCheck.value,
      description: descCheck.value,
      type: typeCheck.value,
      skills: cleanSkills,
      location: locationCheck.value || 'Remote',
      salary: salaryCheck.value,
      deadline: parsedDeadline,
      postedBy: req.user._id,
    });
    const populated = await opportunity.populate('postedBy', BASIC_USER_FIELDS);
    return res.status(201).json({ opportunity: populated });
  } catch {
    return res.status(500).json({ message: 'Server error creating opportunity' });
  }
};

exports.deleteOpportunity = async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid opportunity ID' });
    }

    const opp = await Opportunity.findById(req.params.id);
    if (!opp) return res.status(404).json({ message: 'Opportunity not found' });

    const isOwner = opp.postedBy.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';

    if (!isOwner && !isAdmin) {
      return res.status(403).json({ message: 'Not authorized to delete this opportunity' });
    }

    await Opportunity.findByIdAndDelete(req.params.id);
    return res.json({ message: 'Opportunity deleted successfully', id: req.params.id });
  } catch {
    return res.status(500).json({ message: 'Server error deleting opportunity' });
  }
};

exports.saveOpportunity = async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid opportunity ID' });
    }

    const opp = await Opportunity.findById(req.params.id);
    if (!opp) return res.status(404).json({ message: 'Opportunity not found' });

    const isSaved = opp.savedBy.some((id) => id.toString() === req.user._id.toString());
    const updated = await Opportunity.findByIdAndUpdate(
      req.params.id,
      isSaved ? { $pull: { savedBy: req.user._id } } : { $addToSet: { savedBy: req.user._id } },
      { returnDocument: 'after' }
    );
    return res.json({ saved: !isSaved, opportunity: updated });
  } catch {
    return res.status(500).json({ message: 'Server error saving opportunity' });
  }
};

exports.applyOpportunity = async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid opportunity ID' });
    }

    const opp = await Opportunity.findOneAndUpdate(
      { _id: req.params.id, isActive: true, applicants: { $ne: req.user._id } },
      { $addToSet: { applicants: req.user._id } },
      { returnDocument: 'after' }
    );

    if (!opp) {
      const exists = await Opportunity.findById(req.params.id).select('_id isActive applicants');
      if (!exists) return res.status(404).json({ message: 'Opportunity not found' });
      if (exists.applicants.some((id) => id.toString() === req.user._id.toString())) {
        return res.status(400).json({ message: 'Already applied' });
      }
      return res.status(400).json({ message: 'Opportunity is no longer active' });
    }

    await Notification.create({
      user: opp.postedBy,
      type: 'opportunity',
      title: 'New Application',
      message: `${req.user.name} applied to "${opp.title}"`,
      fromUser: req.user._id,
      link: '/opportunities',
    });
    return res.json({ applied: true, opportunity: opp });
  } catch {
    return res.status(500).json({ message: 'Server error applying to opportunity' });
  }
};
